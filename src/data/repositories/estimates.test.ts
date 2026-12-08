import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalDb } from '@/data/local/db';
import { SyncEngine } from '@/data/sync/engine';
import { MemoryGateway } from '@/data/sync/memoryGateway';
import type { Takeoff } from '@/domain/quantities/takeoff';
import { createMaterial, importMaterials } from './catalog';
import type { RepoContext } from './common';
import {
  addManualItem,
  createEstimateFromTakeoff,
  validUntilFrom,
  estimateTotals,
  issueEstimate,
  itemSource,
  newRevision,
  nextEstimateNumber,
  refreshFromTakeoff,
  setItemMaterial,
  updateEstimate,
  updateItem,
} from './estimates';
import { createProject } from './projects';

let db: LocalDb;
let remote: MemoryGateway;
let engine: SyncEngine;
let ctx: RepoContext;
let n = 0;

beforeEach(async () => {
  db = new LocalDb(`est-${++n}`);
  await db.open();
  remote = new MemoryGateway();
  engine = new SyncEngine(db, remote);
  ctx = { db, userId: 'user-1' };
});
afterEach(async () => {
  await db.delete();
});

const line = (key: string, description: string, unit: 'm' | 'ud', installed: number) => ({
  key, category: 'conductor' as const, description, unit, geometric: installed, reserve: 0, installed, waste: 0, purchase: Math.ceil(installed),
  sources: [{ kind: 'route' as const, id: 'rt1', roomId: 'r1', amount: installed }],
});
const takeoff = (lines: ReturnType<typeof line>[]): Takeoff => ({ lines, warnings: [], counted: { elements: 0, routes: 1 } });

describe('presupuestos', () => {
  it('numera por año', () => {
    expect(nextEstimateNumber([], 2026)).toBe('P2026-001');
    expect(nextEstimateNumber(['P2026-001', 'P2026-009', 'P2025-020'], 2026)).toBe('P2026-010');
  });

  it('crea líneas desde las mediciones, sin precio hasta elegir material, y recuerda el material', async () => {
    const project = await createProject(ctx, { title: 'Obra', clientId: null, installationType: 'vivienda' });
    const cable = await createMaterial(ctx, { code: 'H07-25', description: 'Cable 2,5 mm²', category: 'conductor', unit: 'rollo', purchasePriceCents: 4590, salePriceCents: 6900, wastePct: 0, commercialUnitQty: 100 });
    const t = takeoff([line('conductor:2.5:fase', 'Conductor 2,5 mm² · fase', 'm', 2.6)]);
    const e1 = await createEstimateFromTakeoff(ctx, { projectId: project.id, takeoff: t, vatRate: 21, today: new Date('2026-12-08') });
    expect(e1.number).toBe('P2026-001');
    let [item] = await db.estimate_items.toArray();
    expect(item).toMatchObject({ material_id: null, unit_price_cents: 0, qty_installed: 2.6, qty_purchase: 3, unit: 'm' });
    expect(itemSource(item!)?.sources[0]?.id).toBe('rt1');

    await setItemMaterial(ctx, item!.id, cable.id);
    item = await db.estimate_items.get(item!.id);
    expect(item).toMatchObject({ material_id: cable.id, unit: 'rollo', qty_purchase: 1, unit_price_cents: 6900, description: 'Cable 2,5 mm²' });

    const e2 = await createEstimateFromTakeoff(ctx, { projectId: project.id, takeoff: t, vatRate: 21, today: new Date('2026-12-08') });
    expect(e2.number).toBe('P2026-002');
    const [again] = await db.estimate_items.where('estimate_id').equals(e2.id).toArray();
    expect(again?.material_id).toBe(cable.id);
  });

  it('actualiza con las mediciones sin tocar las líneas manuales', async () => {
    const project = await createProject(ctx, { title: 'Obra', clientId: null, installationType: 'vivienda' });
    const e = await createEstimateFromTakeoff(ctx, { projectId: project.id, takeoff: takeoff([line('a', 'A', 'm', 1), line('b', 'B', 'ud', 2)]), vatRate: 21 });
    await addManualItem(ctx, e.id);
    const r = await refreshFromTakeoff(ctx, e.id, takeoff([line('a', 'A', 'm', 5), line('c', 'C', 'ud', 1)]));
    expect(r).toEqual({ updated: 1, added: 1, removed: 1 });
    const items = await db.estimate_items.where('estimate_id').equals(e.id).sortBy('position');
    expect(items.map((i) => [i.description, i.qty_purchase])).toEqual([['A', 5], ['Partida', 1], ['C', 1]]);
  });

  it('no emite sin precios; al emitir guarda versión y totales, bloquea y permite una revisión', async () => {
    const project = await createProject(ctx, { title: 'Obra', clientId: null, installationType: 'vivienda' });
    await importMaterials(ctx, [{ code: 'T20', description: 'Tubo 20', category: 'tube', unit: 'm', purchasePriceCents: 20, salePriceCents: 45, wastePct: 0, commercialUnitQty: 1 }]);
    const e = await createEstimateFromTakeoff(ctx, { projectId: project.id, takeoff: takeoff([line('channel', 'Tubo', 'm', 2.2)]), vatRate: 21 });
    const deps = { engine, remote };
    expect(await issueEstimate(ctx, deps, e.id)).toEqual({ ok: false, message: expect.stringContaining('sin precio') });

    const [item] = await db.estimate_items.toArray();
    await setItemMaterial(ctx, item!.id, (await db.materials.toArray())[0]!.id);
    await updateEstimate(ctx, e.id, { labour_cents: 5000 });
    const result = await issueEstimate(ctx, deps, e.id);
    expect(result).toEqual({ ok: true });
    const issued = (await db.estimates.get(e.id))!;
    // 3 m × 0,45 = 1,35; + 50,00 = 51,35; IVA 10,78; total 62,13
    expect(issued).toMatchObject({ status: 'issued', subtotal_cents: 5135, taxable_base_cents: 5135, vat_cents: 1078, total_cents: 6213 });
    expect(issued.project_version_id).toBeTruthy();
    expect(remote.table('estimates').get(e.id)).toMatchObject({ status: 'issued', total_cents: 6213 });
    expect(remote.table('project_versions').size).toBe(1);
    await expect(updateItem(ctx, item!.id, { qty_purchase: 9 })).rejects.toThrow('emitido');

    const rev = await newRevision(ctx, e.id);
    expect(rev).toMatchObject({ number: issued.number, revision: 2, status: 'draft', total_cents: null });
    const revItems = await db.estimate_items.where('estimate_id').equals(rev.id).toArray();
    expect(estimateTotals(rev, revItems).totalCents).toBe(6213);
    await expect(newRevision(ctx, e.id)).rejects.toThrow('borrador');
    await issueEstimate(ctx, deps, rev.id);
    expect((await db.estimates.get(e.id))?.status).toBe('superseded');
  });
  it('calcula la validez desde la emisión', () => {
    expect(validUntilFrom('2026-12-08', 30)).toBe('2027-01-07');
    expect(validUntilFrom('2026-12-08', null)).toBeNull();
  });
});

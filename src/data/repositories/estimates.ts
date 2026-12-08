import { purchaseInMaterialUnit } from '@/domain/catalog/catalog';
import { computeTotals } from '@/domain/estimates/totals';
import type { QuantityLine, Takeoff } from '@/domain/quantities/takeoff';
import type { EstimateItemRow, EstimateRow, MaterialRow } from '@/data/model';
import type { RemoteGateway } from '@/data/sync/gateway';
import type { SyncEngine } from '@/data/sync/engine';
import { deleteLocal, insertLocal, updateLocal } from '@/data/sync/mutations';
import { baseFields, newId, type RepoContext } from './common';
import { createProjectVersion } from './versions';

/**
 * Presupuestos. Un borrador se edita libremente; al emitirlo se guarda una versión
 * inmutable del diseño, se fijan los totales y deja de poder editarse. Para cambiarlo
 * se crea una revisión nueva con el mismo número.
 */

/** Traza de una línea generada por las mediciones. */
export interface ItemSource {
  readonly takeoff_key: string;
  readonly installed: number;
  readonly unit: string;
  readonly sources: readonly { readonly kind: 'route' | 'element'; readonly id: string; readonly roomId: string; readonly amount: number }[];
}

export function itemSource(item: Pick<EstimateItemRow, 'source_refs'>): ItemSource | null {
  const refs = item.source_refs as unknown;
  return Array.isArray(refs) && refs[0] && typeof refs[0] === 'object' && 'takeoff_key' in refs[0] ? (refs[0] as ItemSource) : null;
}

export function nextEstimateNumber(existing: readonly string[], year: number): string {
  const prefix = `P${year}-`;
  const max = existing.filter((n) => n.startsWith(prefix)).reduce((m, n) => Math.max(m, Number(n.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(3, '0')}`;
}

export function estimateTotals(estimate: EstimateRow, items: readonly EstimateItemRow[]) {
  return computeTotals({
    lines: items.map((i) => ({ qtyPurchase: i.qty_purchase, unitPriceCents: i.unit_price_cents, discountPct: i.discount_pct })),
    labourCents: estimate.labour_cents,
    travelCents: estimate.travel_cents,
    extrasCents: estimate.extras_cents,
    discountPct: estimate.discount_pct,
    vatRate: estimate.vat_rate,
  });
}

function assertDraft(e: EstimateRow | undefined): asserts e is EstimateRow {
  if (!e) throw new Error('El presupuesto ya no existe.');
  if (e.status !== 'draft') throw new Error('Un presupuesto emitido no se puede modificar: crea una revisión nueva.');
}

async function draftOf(db: RepoContext['db'], estimateId: string): Promise<EstimateRow> {
  const e = await db.estimates.get(estimateId);
  assertDraft(e);
  return e;
}

/** Material usado la última vez para esa línea de medición (en cualquier presupuesto). */
async function rememberedMaterials(db: RepoContext['db']): Promise<Map<string, MaterialRow>> {
  const [items, materials] = await Promise.all([db.estimate_items.toArray(), db.materials.toArray()]);
  const byId = new Map(materials.filter((m) => m.active).map((m) => [m.id, m]));
  const out = new Map<string, MaterialRow>();
  for (const i of [...items].sort((a, b) => a.updated_at.localeCompare(b.updated_at))) {
    const src = itemSource(i);
    const m = i.material_id ? byId.get(i.material_id) : undefined;
    if (src && m) out.set(src.takeoff_key, m);
  }
  return out;
}

function lineFields(line: QuantityLine, material: MaterialRow | undefined) {
  const source: ItemSource = { takeoff_key: line.key, installed: line.installed, unit: line.unit, sources: line.sources.map((s) => ({ ...s })) };
  return {
    material_id: material?.id ?? null,
    description: material?.description ?? line.description,
    unit: material?.unit ?? line.unit,
    qty_installed: line.installed,
    qty_purchase: material ? purchaseInMaterialUnit(line.installed, material) : line.purchase,
    unit_price_cents: material?.sale_price_cents ?? 0,
    source_refs: [source] as unknown as EstimateItemRow['source_refs'],
  };
}

async function insertItem(ctx: RepoContext, estimateId: string, position: number, fields: Partial<EstimateItemRow> & Pick<EstimateItemRow, 'description' | 'unit' | 'qty_purchase' | 'unit_price_cents'>) {
  const row: EstimateItemRow = {
    ...baseFields(ctx.userId),
    id: newId(),
    estimate_id: estimateId,
    material_id: null,
    position,
    qty_installed: 0,
    discount_pct: 0,
    line_total_cents: null,
    source_refs: [],
    ...fields,
  };
  await insertLocal(ctx.db, 'estimate_items', row);
  return row;
}

export async function createEstimateFromTakeoff(ctx: RepoContext, input: { projectId: string; takeoff: Takeoff; vatRate: number; terms?: string | null; today?: Date }): Promise<EstimateRow> {
  const year = (input.today ?? new Date()).getFullYear();
  const numbers = (await ctx.db.estimates.toArray()).map((e) => e.number);
  const estimate: EstimateRow = {
    ...baseFields(ctx.userId),
    id: newId(),
    project_id: input.projectId,
    project_version_id: null,
    number: nextEstimateNumber(numbers, year),
    revision: 1,
    status: 'draft',
    issue_date: null,
    valid_until: null,
    labour_cents: 0,
    travel_cents: 0,
    extras_cents: 0,
    discount_pct: 0,
    vat_rate: input.vatRate,
    subtotal_cents: null,
    taxable_base_cents: null,
    vat_cents: null,
    total_cents: null,
    terms: input.terms ?? null,
    notes: null,
  };
  await insertLocal(ctx.db, 'estimates', estimate);
  const remembered = await rememberedMaterials(ctx.db);
  let position = 0;
  for (const line of input.takeoff.lines) await insertItem(ctx, estimate.id, position++, lineFields(line, remembered.get(line.key)));
  return estimate;
}

/** Actualiza las cantidades con las mediciones actuales; las líneas añadidas a mano no se tocan. */
export async function refreshFromTakeoff(ctx: RepoContext, estimateId: string, takeoff: Takeoff): Promise<{ updated: number; added: number; removed: number }> {
  await draftOf(ctx.db, estimateId);
  const items = await ctx.db.estimate_items.where('estimate_id').equals(estimateId).toArray();
  const materials = new Map((await ctx.db.materials.toArray()).map((m) => [m.id, m]));
  const remembered = await rememberedMaterials(ctx.db);
  const byKey = new Map(items.flatMap((i) => {
    const s = itemSource(i);
    return s ? [[s.takeoff_key, i] as const] : [];
  }));
  let position = items.reduce((m, i) => Math.max(m, i.position), -1) + 1;
  let updated = 0;
  let added = 0;
  let removed = 0;
  for (const line of takeoff.lines) {
    const item = byKey.get(line.key);
    if (!item) {
      await insertItem(ctx, estimateId, position++, lineFields(line, remembered.get(line.key)));
      added++;
      continue;
    }
    byKey.delete(line.key);
    const material = item.material_id ? materials.get(item.material_id) : undefined;
    const f = lineFields(line, material);
    if (item.qty_installed !== f.qty_installed || JSON.stringify(item.source_refs) !== JSON.stringify(f.source_refs)) {
      await updateLocal(ctx.db, 'estimate_items', item.id, { qty_installed: f.qty_installed, qty_purchase: f.qty_purchase, source_refs: f.source_refs });
      updated++;
    }
  }
  for (const gone of byKey.values()) {
    await deleteLocal(ctx.db, 'estimate_items', gone.id);
    removed++;
  }
  return { updated, added, removed };
}

export async function setItemMaterial(ctx: RepoContext, itemId: string, materialId: string | null): Promise<void> {
  const item = await ctx.db.estimate_items.get(itemId);
  if (!item) throw new Error('La línea ya no existe.');
  await draftOf(ctx.db, item.estimate_id);
  const material = materialId ? await ctx.db.materials.get(materialId) : undefined;
  const src = itemSource(item);
  if (!material) {
    await updateLocal(ctx.db, 'estimate_items', itemId, { material_id: null });
    return;
  }
  await updateLocal(ctx.db, 'estimate_items', itemId, {
    material_id: material.id,
    description: material.description,
    unit: material.unit,
    unit_price_cents: material.sale_price_cents ?? 0,
    ...(src ? { qty_purchase: purchaseInMaterialUnit(src.installed, material) } : {}),
  });
}

export async function updateItem(ctx: RepoContext, itemId: string, patch: Partial<Pick<EstimateItemRow, 'description' | 'qty_purchase' | 'unit_price_cents' | 'discount_pct' | 'unit'>>): Promise<void> {
  const item = await ctx.db.estimate_items.get(itemId);
  if (!item) throw new Error('La línea ya no existe.');
  await draftOf(ctx.db, item.estimate_id);
  await updateLocal(ctx.db, 'estimate_items', itemId, patch);
}

export async function addManualItem(ctx: RepoContext, estimateId: string, material?: MaterialRow): Promise<EstimateItemRow> {
  await draftOf(ctx.db, estimateId);
  const items = await ctx.db.estimate_items.where('estimate_id').equals(estimateId).toArray();
  const position = items.reduce((m, i) => Math.max(m, i.position), -1) + 1;
  return insertItem(ctx, estimateId, position, {
    material_id: material?.id ?? null,
    description: material?.description ?? 'Partida',
    unit: material?.unit ?? 'ud',
    qty_purchase: 1,
    unit_price_cents: material?.sale_price_cents ?? 0,
  });
}

export async function deleteItem(ctx: RepoContext, itemId: string): Promise<void> {
  const item = await ctx.db.estimate_items.get(itemId);
  if (!item) return;
  await draftOf(ctx.db, item.estimate_id);
  await deleteLocal(ctx.db, 'estimate_items', itemId);
}

export async function updateEstimate(ctx: RepoContext, id: string, patch: Partial<EstimateRow>): Promise<void> {
  await draftOf(ctx.db, id);
  await updateLocal(ctx.db, 'estimates', id, patch);
}

/** Problemas que impiden emitir (sin inventar precios). */
export function issueProblems(estimate: EstimateRow, items: readonly EstimateItemRow[]): string[] {
  const problems: string[] = [];
  if (items.length === 0) problems.push('El presupuesto no tiene líneas.');
  const noPrice = items.filter((i) => i.unit_price_cents <= 0 && i.discount_pct < 100);
  if (noPrice.length) problems.push(`${noPrice.length} líneas sin precio. Elige un material del catálogo con precio o escribe el precio.`);
  if (estimate.valid_until && estimate.valid_until < new Date().toISOString().slice(0, 10)) problems.push('La fecha de validez ya ha pasado.');
  return problems;
}

export type IssueResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

/** Fecha de validez: emisión + días (calendario), en AAAA-MM-DD. */
export function validUntilFrom(issueDate: string, days: number | null | undefined): string | null {
  if (!days) return null;
  const d = new Date(`${issueDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function issueEstimate(ctx: RepoContext, deps: { readonly engine: SyncEngine; readonly remote: RemoteGateway }, id: string): Promise<IssueResult> {
  const estimate = await draftOf(ctx.db, id);
  const items = await ctx.db.estimate_items.where('estimate_id').equals(id).toArray();
  const problems = issueProblems(estimate, items);
  if (problems.length) return { ok: false, message: problems.join(' ') };
  const version = await createProjectVersion(ctx, deps, estimate.project_id, `Presupuesto ${estimate.number} rev. ${estimate.revision}`);
  if (!version.ok) return version;
  const t = estimateTotals(estimate, items);
  for (const [i, item] of items.entries()) {
    if (item.line_total_cents !== t.lineTotals[i]) await updateLocal(ctx.db, 'estimate_items', item.id, { line_total_cents: t.lineTotals[i] ?? 0 });
  }
  const issueDate = new Date().toISOString().slice(0, 10);
  const profile = await ctx.db.profiles.get(ctx.userId);
  await updateLocal(ctx.db, 'estimates', id, {
    status: 'issued',
    project_version_id: version.version.id,
    issue_date: issueDate,
    valid_until: estimate.valid_until ?? validUntilFrom(issueDate, profile?.default_validity_days),
    subtotal_cents: t.subtotalCents,
    taxable_base_cents: t.taxableBaseCents,
    vat_cents: t.vatCents,
    total_cents: t.totalCents,
  });
  // Las revisiones anteriores emitidas quedan sustituidas.
  const older = (await ctx.db.estimates.where('number').equals(estimate.number).toArray()).filter((e) => e.id !== id && e.status === 'issued');
  for (const o of older) await updateLocal(ctx.db, 'estimates', o.id, { status: 'superseded' });
  await deps.engine.sync();
  return { ok: true };
}

export async function setEstimateOutcome(ctx: RepoContext, id: string, status: 'accepted' | 'rejected'): Promise<void> {
  const e = await ctx.db.estimates.get(id);
  if (!e || e.status !== 'issued') throw new Error('Solo un presupuesto emitido puede aceptarse o rechazarse.');
  await updateLocal(ctx.db, 'estimates', id, { status });
}

/** Copia un presupuesto como borrador con el mismo número y la revisión siguiente. */
export async function newRevision(ctx: RepoContext, id: string): Promise<EstimateRow> {
  const e = await ctx.db.estimates.get(id);
  if (!e) throw new Error('El presupuesto ya no existe.');
  const siblings = await ctx.db.estimates.where('number').equals(e.number).toArray();
  if (siblings.some((s) => s.status === 'draft')) throw new Error('Ya hay una revisión en borrador de este presupuesto.');
  const revision = siblings.reduce((m, s) => Math.max(m, s.revision), 0) + 1;
  const copy: EstimateRow = {
    ...e,
    ...baseFields(ctx.userId),
    id: newId(),
    revision,
    status: 'draft',
    project_version_id: null,
    issue_date: null,
    subtotal_cents: null,
    taxable_base_cents: null,
    vat_cents: null,
    total_cents: null,
  };
  await insertLocal(ctx.db, 'estimates', copy);
  const items = await ctx.db.estimate_items.where('estimate_id').equals(id).sortBy('position');
  for (const i of items) {
    await insertItem(ctx, copy.id, i.position, {
      material_id: i.material_id,
      description: i.description,
      unit: i.unit,
      qty_installed: i.qty_installed,
      qty_purchase: i.qty_purchase,
      unit_price_cents: i.unit_price_cents,
      discount_pct: i.discount_pct,
      source_refs: i.source_refs,
    });
  }
  return copy;
}

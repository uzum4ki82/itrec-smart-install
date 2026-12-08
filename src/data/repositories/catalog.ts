import type { MaterialInput } from '@/domain/catalog/catalog';
import type { MaterialRow, SupplierRow } from '@/data/model';
import { insertLocal, updateLocal } from '@/data/sync/mutations';
import { baseFields, newId, optionalText, type RepoContext } from './common';

/** Catálogo editable de ITREC. Empieza vacío: ningún precio lo pone la aplicación. */

export async function createSupplier({ db, userId }: RepoContext, name: string): Promise<SupplierRow> {
  const clean = name.trim();
  if (!clean) throw new Error('Escribe el nombre del proveedor.');
  const row: SupplierRow = { ...baseFields(userId), id: newId(), name: clean, contact_name: null, phone: null, email: null, notes: null };
  await insertLocal(db, 'suppliers', row);
  return row;
}

export function updateSupplier({ db }: RepoContext, id: string, patch: Partial<SupplierRow>): Promise<void> {
  return updateLocal(db, 'suppliers', id, patch);
}

async function codeTaken(db: RepoContext['db'], code: string, exceptId?: string): Promise<boolean> {
  const upper = code.trim().toUpperCase();
  return (await db.materials.toArray()).some((m) => m.id !== exceptId && m.code.trim().toUpperCase() === upper);
}

export async function createMaterial(ctx: RepoContext, input: MaterialInput & { readonly supplierId?: string | null }): Promise<MaterialRow> {
  const code = input.code.trim();
  if (!code) throw new Error('Escribe un código.');
  if (!input.description.trim()) throw new Error('Escribe la descripción.');
  if (await codeTaken(ctx.db, code)) throw new Error(`Ya existe un material con el código ${code}.`);
  const row: MaterialRow = {
    ...baseFields(ctx.userId),
    id: newId(),
    supplier_id: input.supplierId ?? null,
    code,
    description: input.description.trim(),
    category: input.category,
    unit: input.unit,
    purchase_price_cents: input.purchasePriceCents,
    sale_price_cents: input.salePriceCents,
    margin_pct: null,
    waste_pct: input.wastePct,
    commercial_unit_qty: input.commercialUnitQty,
    active: true,
  };
  await insertLocal(ctx.db, 'materials', row);
  return row;
}

export async function updateMaterial(ctx: RepoContext, id: string, patch: Partial<MaterialRow>): Promise<void> {
  if (patch.code !== undefined) {
    if (!patch.code.trim()) throw new Error('Escribe un código.');
    if (await codeTaken(ctx.db, patch.code, id)) throw new Error(`Ya existe un material con el código ${patch.code}.`);
  }
  if (patch.description !== undefined) patch = { ...patch, description: optionalText(patch.description) ?? '' };
  if (patch.description === '') throw new Error('Escribe la descripción.');
  return updateLocal(ctx.db, 'materials', id, patch);
}

/** Importa filas del CSV: crea las nuevas y actualiza por código las existentes. */
export async function importMaterials(ctx: RepoContext, rows: readonly MaterialInput[]): Promise<{ created: number; updated: number }> {
  const existing = new Map((await ctx.db.materials.toArray()).map((m) => [m.code.trim().toUpperCase(), m]));
  let created = 0;
  let updated = 0;
  for (const r of rows) {
    const current = existing.get(r.code.trim().toUpperCase());
    if (current) {
      await updateLocal(ctx.db, 'materials', current.id, {
        description: r.description,
        category: r.category,
        unit: r.unit,
        purchase_price_cents: r.purchasePriceCents,
        sale_price_cents: r.salePriceCents,
        waste_pct: r.wastePct,
        commercial_unit_qty: r.commercialUnitQty,
        active: true,
      });
      updated++;
    } else {
      await createMaterial(ctx, r);
      created++;
    }
  }
  return { created, updated };
}

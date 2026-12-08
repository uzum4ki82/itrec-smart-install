import { parseEuros } from '@/domain/units/money';

/** Catálogo de materiales: categorías, unidades e importación CSV. Los precios los pone ITREC. */
export const MATERIAL_CATEGORIES = {
  conductor: 'Conductor',
  tube: 'Tubo',
  trunking: 'Canaleta',
  box: 'Caja',
  mechanism: 'Mecanismo',
  protection: 'Protección',
  accessory: 'Accesorio',
  auxiliary: 'Material auxiliar',
  labour: 'Mano de obra',
  other: 'Otro',
} as const;
export type MaterialCategory = keyof typeof MATERIAL_CATEGORIES;

export const MATERIAL_UNITS = { m: 'metro', ud: 'unidad', rollo: 'rollo', caja: 'caja', h: 'hora', kg: 'kg', otro: 'otro' } as const;
export type MaterialUnit = keyof typeof MATERIAL_UNITS;
/** Unidades que son envases: la cantidad comercial dice cuánto contiene cada uno. */
export const PACK_UNITS: ReadonlySet<MaterialUnit> = new Set(['rollo', 'caja']);

export interface MaterialInput {
  readonly code: string;
  readonly description: string;
  readonly category: MaterialCategory;
  readonly unit: MaterialUnit;
  readonly purchasePriceCents: number | null;
  readonly salePriceCents: number | null;
  readonly wastePct: number;
  readonly commercialUnitQty: number;
}

export interface CsvResult {
  readonly rows: readonly (MaterialInput & { readonly line: number })[];
  readonly errors: readonly { readonly line: number; readonly message: string }[];
}

const norm = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, '_');

const CATEGORY_BY_NAME: Record<string, MaterialCategory> = Object.fromEntries(
  Object.entries(MATERIAL_CATEGORIES).flatMap(([k, label]) => [
    [k, k as MaterialCategory],
    [norm(label), k as MaterialCategory],
  ]),
);
Object.assign(CATEGORY_BY_NAME, { cable: 'conductor', tubo_corrugado: 'tube', mecanismos: 'mechanism', proteccion: 'protection', auxiliar: 'auxiliary' });

const UNIT_BY_NAME: Record<string, MaterialUnit> = Object.fromEntries(
  Object.entries(MATERIAL_UNITS).flatMap(([k, label]) => [
    [k, k as MaterialUnit],
    [norm(label), k as MaterialUnit],
  ]),
);
Object.assign(UNIT_BY_NAME, { metros: 'm', u: 'ud', uds: 'ud', unidades: 'ud', horas: 'h' });

const HEADERS: Record<string, keyof MaterialInput> = {
  codigo: 'code',
  descripcion: 'description',
  categoria: 'category',
  unidad: 'unit',
  precio_compra: 'purchasePriceCents',
  precio_venta: 'salePriceCents',
  desperdicio: 'wastePct',
  unidad_venta: 'commercialUnitQty',
};
export const CSV_TEMPLATE = 'codigo;descripcion;categoria;unidad;precio_compra;precio_venta;desperdicio;unidad_venta';

/** Separa una línea CSV respetando comillas. */
function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i] as string;
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === sep && !quoted) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

function parseNumber(text: string): number | null {
  const t = text.replace('%', '').trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** CSV con cabecera (separador «;» o «,»). Columnas obligatorias: codigo, descripcion, categoria, unidad. */
export function parseMaterialsCsv(text: string): CsvResult {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const headerIndex = lines.findIndex((l) => l.trim() !== '');
  if (headerIndex < 0) return { rows: [], errors: [{ line: 1, message: 'El archivo está vacío.' }] };
  const headerLine = lines[headerIndex] as string;
  const sep = headerLine.split(';').length >= headerLine.split(',').length ? ';' : ',';
  const header = splitLine(headerLine, sep).map((h) => HEADERS[norm(h)]);
  const missing = (['code', 'description', 'category', 'unit'] as const).filter((k) => !header.includes(k));
  if (missing.length) return { rows: [], errors: [{ line: headerIndex + 1, message: `Faltan columnas: ${missing.map((k) => Object.keys(HEADERS).find((h) => HEADERS[h] === k)).join(', ')}. Usa la cabecera: ${CSV_TEMPLATE}` }] };

  const rows: (MaterialInput & { line: number })[] = [];
  const errors: { line: number; message: string }[] = [];
  const seen = new Set<string>();
  for (let i = headerIndex + 1; i < lines.length; i++) {
    const raw = lines[i] as string;
    if (raw.trim() === '') continue;
    const line = i + 1;
    const cells = splitLine(raw, sep);
    const get = (k: keyof MaterialInput) => {
      const idx = header.indexOf(k);
      return idx >= 0 ? (cells[idx] ?? '') : '';
    };
    const problems: string[] = [];
    const code = get('code');
    const description = get('description');
    const category = CATEGORY_BY_NAME[norm(get('category'))];
    const unit = UNIT_BY_NAME[norm(get('unit'))];
    if (!code) problems.push('falta el código');
    else if (seen.has(code.toUpperCase())) problems.push(`código ${code} repetido en el archivo`);
    if (!description) problems.push('falta la descripción');
    if (!category) problems.push(`categoría «${get('category')}» desconocida`);
    if (!unit) problems.push(`unidad «${get('unit')}» desconocida`);
    const money = (k: 'purchasePriceCents' | 'salePriceCents', label: string) => {
      const t = get(k);
      if (t.trim() === '') return null;
      const c = parseEuros(t);
      if (c === null) problems.push(`${label} «${t}» no válido`);
      return c;
    };
    const purchase = money('purchasePriceCents', 'precio de compra');
    const sale = money('salePriceCents', 'precio de venta');
    const waste = parseNumber(get('wastePct')) ?? 0;
    if (waste < 0 || waste > 100) problems.push('desperdicio fuera de 0–100 %');
    const cuq = parseNumber(get('commercialUnitQty')) ?? 1;
    if (cuq <= 0) problems.push('unidad de venta debe ser mayor que 0');
    if (problems.length || !category || !unit) {
      errors.push({ line, message: problems.join('; ') });
      continue;
    }
    seen.add(code.toUpperCase());
    rows.push({ line, code, description, category, unit, purchasePriceCents: purchase, salePriceCents: sale, wastePct: waste, commercialUnitQty: cuq });
  }
  return { rows, errors };
}

/** Cantidad a pedir en la unidad del material a partir de la cantidad instalada. */
export function purchaseInMaterialUnit(installed: number, material: { readonly unit: string; readonly waste_pct: number; readonly commercial_unit_qty: number }): number {
  const needed = installed * (1 + material.waste_pct / 100);
  const cuq = material.commercial_unit_qty > 0 ? material.commercial_unit_qty : 1;
  if (PACK_UNITS.has(material.unit as MaterialUnit)) return Math.ceil(needed / cuq - 1e-9);
  return Math.round(Math.ceil(needed / cuq - 1e-9) * cuq * 1000) / 1000;
}

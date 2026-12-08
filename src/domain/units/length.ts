/**
 * Longitudes introducidas por el instalador.
 * La fuente única es el milímetro; la interfaz trabaja en centímetros por defecto
 * y acepta un sufijo explícito (mm, cm, m). Coma o punto como separador decimal.
 */
export type LengthUnit = 'mm' | 'cm' | 'm';

const FACTOR: Record<LengthUnit, number> = { mm: 1, cm: 10, m: 1000 };

/** Límites de cordura para una medida de obra (no son requisitos normativos). */
export const MIN_LENGTH_MM = 1;
export const MAX_LENGTH_MM = 100_000;

export type ParsedLength =
  | { readonly ok: true; readonly mm: number | null }
  | { readonly ok: false; readonly message: string };

const PATTERN = /^(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?$/i;

/**
 * Convierte texto en milímetros redondeados a 0,1 mm.
 * Texto vacío significa «sin medir» (mm = null), nunca cero.
 */
export function parseLength(input: string, defaultUnit: LengthUnit = 'cm'): ParsedLength {
  const text = input.trim();
  if (text === '') return { ok: true, mm: null };
  const match = PATTERN.exec(text);
  if (!match?.[1]) {
    return { ok: false, message: 'Escribe un número, por ejemplo 245 o 2,45 m.' };
  }
  const value = Number(match[1].replace(',', '.'));
  const unit = (match[2]?.toLowerCase() as LengthUnit | undefined) ?? defaultUnit;
  const mm = Math.round(value * FACTOR[unit] * 10) / 10;
  if (mm < MIN_LENGTH_MM) return { ok: false, message: 'La medida debe ser mayor que cero.' };
  if (mm > MAX_LENGTH_MM) return { ok: false, message: 'La medida supera 100 m. Revisa la unidad.' };
  return { ok: true, mm };
}

/** Muestra milímetros en la unidad pedida, con coma decimal y sin ceros sobrantes. */
export function formatLength(mm: number | null | undefined, unit: LengthUnit = 'cm'): string {
  if (mm === null || mm === undefined) return '';
  // Precisión de 0,1 mm en cualquier unidad.
  const digits = unit === 'mm' ? 1 : unit === 'cm' ? 2 : 4;
  return (mm / FACTOR[unit]).toLocaleString('es-ES', { maximumFractionDigits: digits, useGrouping: false });
}

import { formatCents, parseEuros } from '@/domain/units/money';
import type { Validation } from './AutoSaveField';

/** Analizadores de importes, porcentajes y cantidades para campos con guardado automático. */
export const numberParsers = {
  euros: (text: string): Validation<number> => {
    const v = parseEuros(text.trim() === '' ? '0' : text);
    return v === null ? { ok: false, message: 'Escribe un importe, por ejemplo 12,50.' } : { ok: true, value: v };
  },
  optionalEuros: (text: string): Validation<number | null> => {
    if (text.trim() === '') return { ok: true, value: null };
    const v = parseEuros(text);
    return v === null ? { ok: false, message: 'Escribe un importe, por ejemplo 12,50.' } : { ok: true, value: v };
  },
  percent: (text: string): Validation<number> => {
    const t = text.replace('%', '').trim().replace(',', '.');
    const v = t === '' ? 0 : Number(t);
    if (!Number.isFinite(v) || v < 0 || v > 100) return { ok: false, message: 'Escribe un porcentaje entre 0 y 100.' };
    return { ok: true, value: Math.round(v * 100) / 100 };
  },
  quantity: (text: string): Validation<number> => {
    const v = Number(text.trim().replace(',', '.'));
    if (text.trim() === '' || !Number.isFinite(v) || v < 0) return { ok: false, message: 'Escribe una cantidad (0 o más).' };
    return { ok: true, value: Math.round(v * 1000) / 1000 };
  },
  positiveQuantity: (text: string): Validation<number> => {
    const v = Number(text.trim().replace(',', '.'));
    if (!Number.isFinite(v) || v <= 0) return { ok: false, message: 'Debe ser mayor que 0.' };
    return { ok: true, value: Math.round(v * 1000) / 1000 };
  },
};

/** Texto editable para un importe (sin símbolo). */
export function centsText(cents: number | null): string {
  if (cents === null) return '';
  return (cents / 100).toFixed(2).replace('.', ',');
}
export function numberText(n: number): string {
  return String(n).replace('.', ',');
}
export { formatCents };

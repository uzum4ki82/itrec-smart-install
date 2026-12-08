import type { Validation } from '@/features/shared/AutoSaveField';

/** IVA en porcentaje (0–100) con coma o punto decimal. */
export function parseVatRate(text: string): Validation<number> {
  const t = text.trim().replace('%', '').replace(',', '.').trim();
  const value = Number(t);
  if (t === '' || !Number.isFinite(value)) return { ok: false, message: 'Escribe un porcentaje, por ejemplo 21.' };
  if (value < 0 || value > 100) return { ok: false, message: 'El IVA debe estar entre 0 y 100 %.' };
  return { ok: true, value: Math.round(value * 100) / 100 };
}


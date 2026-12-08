import type { CalibrationQuality } from '@/data/model';

export const QUALITY: Record<CalibrationQuality, { label: string; tone: string; detail: string }> = {
  uncalibrated: { label: 'Sin calibrar', tone: 'text-itrec-ink-soft', detail: 'Aún no se puede medir sobre esta foto.' },
  good: { label: 'Calibración buena', tone: 'text-state-ok', detail: 'Error de control dentro de 2 cm.' },
  review: { label: 'Revisar calibración', tone: 'text-state-warn', detail: 'Error de control entre 2 y 5 cm: comprueba las marcas y las medidas.' },
  invalid: { label: 'Calibración no válida', tone: 'text-state-error', detail: 'Error de control mayor de 5 cm: no uses esta foto para medir.' },
};

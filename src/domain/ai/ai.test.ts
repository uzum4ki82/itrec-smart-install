import { describe, expect, it } from 'vitest';
import { computeHomography, invert, type Mat3 } from '@/domain/geometry/homography';
import { buildPrompt, parsePhotoAnalysis } from '../../../supabase/functions/_shared/photoAnalysis';
import { proposalsFromAnalysis } from './proposals';

// Pared de 4000 × 2500 mm que ocupa (200,150)–(1400,1050) en una foto de 1600 × 1200.
const H = computeHomography(
  [{ x: 0, y: 2500 }, { x: 4000, y: 2500 }, { x: 4000, y: 0 }, { x: 0, y: 0 }],
  [{ x: 200, y: 150 }, { x: 1400, y: 150 }, { x: 1400, y: 1050 }, { x: 200, y: 1050 }],
) as Mat3;
const photo = { width_px: 1600, height_px: 1200, inverse: invert(H) as Mat3 };
const wall = { length: 4000, height: 2500 };

const sample = {
  items: [
    { type: 'socket', x: 0.5, y: 1050 / 1200 - (300 * 0.36) / 1200, certainty: 'visible', confidence: 0.9, note: 'Enchufe doble' },
    { type: 'obstacle', x: 0.3, y: 0.5, certainty: 'inferred', confidence: 0.3, note: 'Posible tubería' },
    { type: 'window', x: 0.02, y: 0.5, certainty: 'visible', confidence: 0.8, note: 'Fuera de la pared' },
  ],
  suggestions: [{ type: 'switch', x: 0.2, y: 0.5, confidence: 0.6, reason: 'Junto a la puerta' }],
  questions: ['¿Dónde está el cuadro?'],
  limitations: ['No se ve el interior de la pared'],
};

describe('contrato de la IA', () => {
  it('acepta una respuesta válida', () => {
    expect(parsePhotoAnalysis(sample).ok).toBe(true);
  });
  it('rechaza medidas, campos de más y valores fuera de rango', () => {
    const withSize = { ...sample, items: [{ ...sample.items[0], width_mm: 80 }] };
    expect(parsePhotoAnalysis(withSize).ok).toBe(false);
    const outOfRange = { ...sample, items: [{ ...sample.items[0], x: 1.5 }] };
    const r = parsePhotoAnalysis(outOfRange);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/items\.0\.x/);
    expect(parsePhotoAnalysis({ ...sample, items: [{ ...sample.items[0], type: 'pilar' }] }).ok).toBe(false);
  });
  it('el prompt prohíbe medidas y afirmaciones sobre el interior de la pared', () => {
    const p = buildPrompt({ wallLabel: 'A', wallLengthMm: 4000, wallHeightMm: 2500, roomType: 'salon' });
    expect(p).toMatch(/no des medidas/i);
    expect(p).toMatch(/dentro de la pared/);
    expect(p).toMatch(/REBT/);
  });
});

describe('propuestas sobre la pared', () => {
  it('sitúa los puntos con la calibración y marca el origen', () => {
    const parsed = parsePhotoAnalysis(sample);
    if (!parsed.ok) throw new Error('no válido');
    const set = proposalsFromAnalysis(parsed.value, photo, wall);
    expect(set.outside).toBe(1);
    const socket = set.proposals.find((p) => p.type === 'socket');
    expect(socket?.u).toBeCloseTo(2000, -1);
    expect(socket?.v).toBeCloseTo(300, -1);
    expect(socket?.origin).toBe('ai_detected');
    expect(set.proposals.find((p) => p.type === 'obstacle')?.origin).toBe('unknown');
    expect(set.proposals.find((p) => p.type === 'switch')).toMatchObject({ origin: 'ai_estimated', note: 'Propuesta: Junto a la puerta' });
    expect(set.questions).toEqual(['¿Dónde está el cuadro?']);
  });
});

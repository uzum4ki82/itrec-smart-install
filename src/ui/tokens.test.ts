import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Lee los tokens reales de index.css para que la prueba no se desincronice del tema.
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
const tokens = Object.fromEntries(
  [...css.matchAll(/--color-([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]),
) as Record<string, string>;

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const token = (name: string): string => {
  const value = tokens[name];
  if (!value) throw new Error(`Token no encontrado: ${name}`);
  return value;
};

describe('contraste de la identidad ITREC (WCAG AA)', () => {
  it('calcula el contraste conocido negro/blanco = 21', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });

  // Pares texto/fondo que usa la interfaz. AA exige 4.5 para texto normal.
  const pairs: Array<[string, string]> = [
    ['itrec-ink', 'itrec-surface'],
    ['itrec-ink', 'itrec-muted'],
    ['itrec-ink-soft', 'itrec-surface'],
    ['itrec-ink-soft', 'itrec-muted'],
    ['itrec-surface', 'itrec-navy'],
    ['itrec-surface', 'itrec-navy-600'],
    ['itrec-surface', 'itrec-electric-700'],
    ['itrec-electric-700', 'itrec-surface'],
    ['itrec-electric-300', 'itrec-navy'],
    ['itrec-surface', 'state-error'],
    ['state-error', 'itrec-surface'],
    ['state-ok', 'itrec-surface'],
    ['itrec-surface', 'state-warn'],
  ];

  it.each(pairs)('%s sobre %s ≥ 4.5:1', (fg, bg) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
  });

  it('el azul eléctrico del logotipo no se usa para texto pequeño sobre blanco (no alcanza AA)', () => {
    expect(contrast(token('itrec-electric'), token('itrec-surface'))).toBeLessThan(4.5);
  });
});

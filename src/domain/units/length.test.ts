import { describe, expect, it } from 'vitest';
import { formatLength, parseLength } from './length';

describe('parseLength', () => {
  it('interpreta centímetros por defecto', () => {
    expect(parseLength('245')).toEqual({ ok: true, mm: 2450 });
    expect(parseLength('245,5')).toEqual({ ok: true, mm: 2455 });
  });
  it('acepta unidades explícitas', () => {
    expect(parseLength('2,45 m')).toEqual({ ok: true, mm: 2450 });
    expect(parseLength('2.45m')).toEqual({ ok: true, mm: 2450 });
    expect(parseLength('2450 mm')).toEqual({ ok: true, mm: 2450 });
    expect(parseLength('12 CM')).toEqual({ ok: true, mm: 120 });
  });
  it('redondea a 0,1 mm sin errores de coma flotante', () => {
    expect(parseLength('0,1234 m')).toEqual({ ok: true, mm: 123.4 });
    expect(parseLength('33,33')).toEqual({ ok: true, mm: 333.3 });
  });
  it('vacío significa sin medir, no cero', () => {
    expect(parseLength('  ')).toEqual({ ok: true, mm: null });
  });
  it('rechaza texto, negativos, cero y valores absurdos', () => {
    expect(parseLength('abc').ok).toBe(false);
    expect(parseLength('-20').ok).toBe(false);
    expect(parseLength('0').ok).toBe(false);
    expect(parseLength('2 metros').ok).toBe(false);
    expect(parseLength('150 m').ok).toBe(false);
  });
});

describe('formatLength', () => {
  it('formatea con coma decimal', () => {
    expect(formatLength(2455)).toBe('245,5');
    expect(formatLength(2450, 'm')).toBe('2,45');
    expect(formatLength(2450, 'mm')).toBe('2450');
    expect(formatLength(null)).toBe('');
  });
  it('ida y vuelta conserva el valor', () => {
    for (const mm of [1, 99.9, 2450, 3333.3, 99_999.9]) {
      const parsed = parseLength(formatLength(mm));
      expect(parsed).toEqual({ ok: true, mm });
    }
  });
});

import { describe, expect, it } from 'vitest';
import { parseValidityDays, parseVatRate } from './vat';

describe('parseVatRate', () => {
  it('acepta porcentajes con coma, punto o símbolo', () => {
    expect(parseVatRate('21')).toEqual({ ok: true, value: 21 });
    expect(parseVatRate('10,5 %')).toEqual({ ok: true, value: 10.5 });
    expect(parseVatRate('0')).toEqual({ ok: true, value: 0 });
  });
  it('rechaza vacíos y fuera de rango', () => {
    expect(parseVatRate('').ok).toBe(false);
    expect(parseVatRate('101').ok).toBe(false);
    expect(parseVatRate('abc').ok).toBe(false);
  });
});

describe('parseValidityDays', () => {
  it('acepta días enteros de 1 a 365 o vacío', () => {
    expect(parseValidityDays('30')).toEqual({ ok: true, value: 30 });
    expect(parseValidityDays(' ')).toEqual({ ok: true, value: null });
    expect(parseValidityDays('0').ok).toBe(false);
    expect(parseValidityDays('12,5').ok).toBe(false);
    expect(parseValidityDays('400').ok).toBe(false);
  });
});

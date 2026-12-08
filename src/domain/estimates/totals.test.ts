import { describe, expect, it } from 'vitest';
import { formatCents, marginPct, multiplyCents, parseEuros, percentOf, roundHalfUp } from '@/domain/units/money';
import { computeTotals, lineTotal } from './totals';

describe('dinero en céntimos', () => {
  it('redondea la mitad hacia arriba sin errores de coma flotante', () => {
    expect(roundHalfUp(2.5)).toBe(3);
    expect(roundHalfUp(1.005 * 100)).toBe(101);
    expect(multiplyCents(105, 2.5)).toBe(263); // 262,5 → 263
    expect(multiplyCents(33, 0.333)).toBe(11);
    expect(percentOf(1005, 21)).toBe(211); // 211,05
    expect(percentOf(250, 10)).toBe(25);
  });
  it('lee y escribe euros', () => {
    expect(parseEuros('12,5')).toBe(1250);
    expect(parseEuros('1.234,56 €')).toBe(123456);
    expect(parseEuros('0.99')).toBe(99);
    expect(parseEuros('12,345')).toBeNull();
    expect(parseEuros('-3')).toBeNull();
    expect(parseEuros('')).toBeNull();
    expect(formatCents(123456)).toMatch(/^1\.?234,56\s€$/);
    expect(formatCents(null)).toBe('—');
  });
  it('margen sobre venta como la base de datos', () => {
    expect(marginPct(700, 1000)).toBe(30);
    expect(marginPct(100, 300)).toBe(66.67);
    expect(marginPct(null, 1000)).toBeNull();
  });
});

describe('totales del presupuesto', () => {
  it('suma líneas, mano de obra, desplazamiento y extras; descuento; IVA; cuadra al céntimo', () => {
    const t = computeTotals({
      lines: [
        { qtyPurchase: 3, unitPriceCents: 125, discountPct: 0 }, // 3,75
        { qtyPurchase: 100, unitPriceCents: 49, discountPct: 10 }, // 49,00 − 4,90
        { qtyPurchase: 2, unitPriceCents: 333, discountPct: 0 }, // 6,66
      ],
      labourCents: 12000,
      travelCents: 3000,
      extrasCents: 0,
      discountPct: 5,
      vatRate: 21,
    });
    expect(t.lineTotals).toEqual([375, 4410, 666]);
    expect(t.materialsCents).toBe(5451);
    expect(t.subtotalCents).toBe(20451);
    expect(t.discountCents).toBe(1023); // 1022,55
    expect(t.taxableBaseCents).toBe(19428);
    expect(t.vatCents).toBe(4080); // 4079,88
    expect(t.totalCents).toBe(t.taxableBaseCents + t.vatCents);
  });
  it('sin nada, todo a cero', () => {
    const t = computeTotals({ lines: [], labourCents: 0, travelCents: 0, extrasCents: 0, discountPct: 0, vatRate: 21 });
    expect(t.totalCents).toBe(0);
  });
  it('línea con descuento total', () => {
    expect(lineTotal({ qtyPurchase: 1, unitPriceCents: 999, discountPct: 100 })).toBe(0);
  });
});

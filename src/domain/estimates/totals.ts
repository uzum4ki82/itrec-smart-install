import { multiplyCents, percentOf } from '@/domain/units/money';

/**
 * Totales de un presupuesto, en céntimos enteros.
 *  línea = redondeo(cantidad de compra × precio unitario) − descuento de la línea
 *  subtotal = líneas + mano de obra + desplazamientos + gastos adicionales
 *  base imponible = subtotal − descuento general
 *  IVA = redondeo(base × tipo) · total = base + IVA
 * Cada importe se redondea una vez, al céntimo, y la suma cuadra siempre.
 */
export interface EstimateLineInput {
  readonly qtyPurchase: number;
  readonly unitPriceCents: number;
  readonly discountPct: number;
}

export interface EstimateInput {
  readonly lines: readonly EstimateLineInput[];
  readonly labourCents: number;
  readonly travelCents: number;
  readonly extrasCents: number;
  readonly discountPct: number;
  readonly vatRate: number;
}

export interface EstimateTotals {
  readonly lineTotals: readonly number[];
  readonly materialsCents: number;
  readonly subtotalCents: number;
  readonly discountCents: number;
  readonly taxableBaseCents: number;
  readonly vatCents: number;
  readonly totalCents: number;
}

export function lineTotal(line: EstimateLineInput): number {
  const gross = multiplyCents(line.unitPriceCents, line.qtyPurchase);
  return gross - percentOf(gross, line.discountPct);
}

export function computeTotals(input: EstimateInput): EstimateTotals {
  const lineTotals = input.lines.map(lineTotal);
  const materialsCents = lineTotals.reduce((s, x) => s + x, 0);
  const subtotalCents = materialsCents + input.labourCents + input.travelCents + input.extrasCents;
  const discountCents = percentOf(subtotalCents, input.discountPct);
  const taxableBaseCents = subtotalCents - discountCents;
  const vatCents = percentOf(taxableBaseCents, input.vatRate);
  return { lineTotals, materialsCents, subtotalCents, discountCents, taxableBaseCents, vatCents, totalCents: taxableBaseCents + vatCents };
}

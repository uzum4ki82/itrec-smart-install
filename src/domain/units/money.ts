/**
 * Dinero en céntimos enteros (ADR 0006). Las operaciones con porcentajes y cantidades
 * decimales se hacen con enteros y se redondean una sola vez, a la mitad hacia arriba
 * (los importes nunca son negativos).
 */

/** Redondeo a entero, mitad hacia arriba, sin errores de coma flotante en x,5. */
export function roundHalfUp(n: number): number {
  return Math.floor(n + 0.5 + 1e-9);
}

/** Céntimos × cantidad (hasta 3 decimales). */
export function multiplyCents(cents: number, qty: number): number {
  const milli = Math.round(qty * 1000);
  return roundHalfUp((cents * milli) / 1000);
}

/** Porcentaje (hasta 2 decimales) de un importe en céntimos. */
export function percentOf(cents: number, pct: number): number {
  const hundredths = Math.round(pct * 100);
  return roundHalfUp((cents * hundredths) / 10_000);
}

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
export function formatCents(cents: number | null | undefined): string {
  return cents === null || cents === undefined ? '—' : euros.format(cents / 100);
}

/** «12,5», «12.50», «1.234,56 €» → céntimos. Null si no es un importe válido. */
export function parseEuros(text: string): number | null {
  let t = text.replace(/€|\s/g, '');
  if (t === '') return null;
  // Con coma decimal, los puntos son de miles.
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [int, dec = ''] = t.split('.') as [string, string?];
  return Number(int) * 100 + Number(dec.padEnd(2, '0'));
}

/** Margen sobre venta, en % con 2 decimales (igual que la columna generada de la base de datos). */
export function marginPct(purchaseCents: number | null, saleCents: number | null): number | null {
  if (purchaseCents === null || saleCents === null || saleCents <= 0) return null;
  return Math.round(((saleCents - purchaseCents) * 100 * 100) / saleCents) / 100;
}

# ADR 0006 · Dinero en céntimos enteros

**Contexto.** Las sumas, descuentos e IVA deben cuadrar al céntimo.

**Decisión.** Todos los importes se guardan como `bigint` en céntimos. La base de datos exige `total = base imponible + IVA`. Reglas (FASE 9, `src/domain/units/money.ts` y `src/domain/estimates/totals.ts`): cada importe se redondea una sola vez al céntimo, mitad hacia arriba; línea = cantidad × precio − descuento de línea; subtotal = líneas + mano de obra + desplazamientos + gastos; base = subtotal − descuento general; IVA = base × tipo; total = base + IVA.

**Consecuencias.** Sin errores de coma flotante. La interfaz formatea a euros.

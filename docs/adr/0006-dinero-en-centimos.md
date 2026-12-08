# ADR 0006 · Dinero en céntimos enteros

**Contexto.** Las sumas, descuentos e IVA deben cuadrar al céntimo.

**Decisión.** Todos los importes se guardan como `bigint` en céntimos. La base de datos exige `total = base imponible + IVA`. Las reglas de redondeo se implementarán y probarán en el dominio (FASE 9).

**Consecuencias.** Sin errores de coma flotante. La interfaz formatea a euros.

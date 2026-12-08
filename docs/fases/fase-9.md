# FASE 9 · Catálogo y presupuestos

**Objetivo.** Un catálogo de materiales editable por ITREC (empieza vacío) y presupuestos que parten de las mediciones, con precios de compra y venta, margen, mano de obra, desplazamientos, gastos, descuentos, IVA y condiciones, calculados al céntimo.

**Dependencias.** FASE 8 (mediciones con origen), versiones del proyecto (FASE 3), tablas `suppliers`, `materials`, `estimates` y `estimate_items` con RLS (FASE 1). ADR 0006.

**Riesgos.**
- Precios inventados. Mitigación: catálogo vacío, sin ejemplos; una partida sin material tiene precio 0 y **no se puede emitir** mientras haya líneas sin precio.
- Errores de redondeo. Mitigación: céntimos enteros, cada importe se redondea una vez (mitad hacia arriba) y `total = base + IVA` siempre; pruebas con casos x,5.
- Presupuesto que no corresponde al diseño. Mitigación: al emitir se guarda una versión inmutable del proyecto y el presupuesto apunta a ella; después no se puede editar, solo crear una revisión.
- Columna generada `margin_pct`. Mitigación: es un campo del servidor y nunca se envía.

## Qué se ha hecho

- **Dominio**: `src/domain/units/money.ts` (redondeo, porcentajes, lectura de euros «1.234,56», margen sobre venta), `src/domain/estimates/totals.ts` (líneas, subtotal, descuento general, base, IVA, total) y `src/domain/catalog/catalog.ts` (categorías, unidades, importación CSV con errores por línea y cantidad de compra en la unidad del material: rollos o cajas por contenido, metros por múltiplo de venta, con desperdicio).
- **Datos**: las cuatro tablas pasan a sincronizarse sin conexión (Dexie v4).
- **Materiales** (`/materiales`): alta, edición con guardado automático (código, descripción, categoría, unidad, compra, venta, margen calculado, desperdicio, contenido o múltiplo de venta, proveedor), archivar, búsqueda, importación CSV (actualiza por código) y proveedores.
- **Presupuestos**: «Nuevo presupuesto» en la ficha del proyecto crea un borrador numerado `PAAAA-NNN` con una partida por cada línea de medición (con su origen). Al elegir el material se ponen la descripción, la unidad, el precio de venta y la cantidad de compra; la próxima vez se propone el mismo material para esa medición. Partidas a mano, «Actualizar con las mediciones» (sin tocar las partidas manuales), mano de obra, desplazamientos, gastos, descuentos por línea y general, IVA (por defecto el de Ajustes), validez, condiciones y observaciones.
- **Emisión**: exige conexión, guarda una versión del proyecto, fija los totales y bloquea la edición. Después: aceptado o rechazado por el cliente, o «Crear revisión» (mismo número, revisión siguiente); al emitir una revisión la anterior queda «Sustituida».
- Lista global en `/presupuestos`.

## Criterios de aceptación

| Criterio | Resultado |
| --- | --- |
| Catálogo editable, sin precios inventados | Cumplido (vacío; CSV) |
| Compra, venta, margen, mano de obra, desplazamientos, gastos, IVA, descuentos, observaciones, condiciones | Cumplido |
| Sumas e impuestos al céntimo | Cumplido (unitarias y E2E: 126,40 + 26,54 = 152,94 €) |
| Partidas enlazadas a las mediciones | Cumplido (origen por partida) |
| Presupuesto emitido inmutable y vinculado a una versión | Cumplido (repositorio y E2E) |

## Pruebas

- Unitarias: dinero y totales (6), catálogo y CSV (5), repositorio de presupuestos con servidor en memoria (4). Total: 139.
- E2E: catálogo e importación; presupuesto completo con emisión y revisión. Total: 56 (2 omitidas, que necesitan Supabase real).
- Lint, compilación, build y comprobación de secretos sin errores.

## Limitaciones

- La mano de obra es un importe; se puede presupuestar por horas con un material de unidad «hora».
- No hay plantilla de condiciones comerciales: las escribe ITREC en cada presupuesto (se podrá guardar una por defecto en Ajustes).
- El PDF del presupuesto llega en la FASE 10.

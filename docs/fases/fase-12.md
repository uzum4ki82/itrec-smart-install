# FASE 12 · Pruebas y optimización

**Objetivo.** Cerrar el MVP: revisar normativa pendiente, completar configuraciones comerciales, ampliar las pruebas (accesibilidad, uso táctil, sin conexión) y medir el rendimiento.

**Dependencias.** Fases 1 a 11. Migración 0005 (solo añade columnas) aplicada en Supabase.

**Riesgos.**
- Incorporar valores normativos mal transcritos. Mitigación: dos fuentes coincidentes, la diferencia de una tercera registrada en `docs/errores.md` y cotejo con el BOE pendiente; fuera de tabla no se comprueba nada.
- Cambiar la base de datos en producción. Mitigación: la migración solo añade dos columnas opcionales; no toca datos.

## Qué se ha hecho

- **ITC-BT-21, tablas 2 y 5**: diámetro exterior mínimo del tubo según sección y número de conductores (1,5–16 mm², 1–5 conductores). El editor muestra el mínimo junto al diámetro y avisa si el tubo es menor; las mediciones también lo avisan. Documentado en `docs/parametros-normativos.md`.
- **Ajustes**: condiciones comerciales por defecto (se copian en cada presupuesto nuevo) y validez en días (al emitir, si el presupuesto no tiene fecha, vale esos días). Migración `20261208000005`, aplicada en Supabase y comprobada.
- **Pruebas de accesibilidad y uso táctil** (`tests/e2e/a11y.spec.ts`), sin dependencias: nombre accesible en todo control, imágenes con texto alternativo, sin desborde horizontal y botones de al menos 44 px en Android, en nueve pantallas y el presupuesto. Una prueba comprueba que la auditoría detecta los fallos.
- **Rendimiento** (build de producción): arranque con unos 765 KB de JavaScript sin comprimir (≈ 230 KB comprimido: React, Supabase, Dexie, Zod y la app). El editor (Konva, 333 KB) y los PDF (≈ 25 KB) se cargan solo al usarlos y quedan en la caché del service worker para trabajar sin conexión.

## Criterios de aceptación

| Criterio | Resultado |
| --- | --- |
| Pruebas de calibración, geometría, longitudes, conductores, materiales, presupuestos, impuestos, PDF y seguridad | Cumplido (unitarias, RLS y E2E) |
| Funcionamiento Android y Windows | Cumplido en emulación (Pixel 7 y escritorio 1366 × 768); prueba en dispositivo real pendiente de publicar |
| Accesibilidad y botones táctiles | Cumplido (E2E) |
| Normativa: nada sin fuente | Cumplido (fuentes y estado de verificación documentados) |

## Pruebas

- Unitarias: 166. RLS: todas superadas. E2E: 72 (2 omitidas, que necesitan Supabase real).
- Lint, compilación, build y comprobación de secretos sin errores.

## Queda para después del MVP

Girar y recortar fotos, limpieza de archivos huérfanos, parámetros de diseño en Ajustes, dimensionamiento eléctrico (ITC-BT-19/25), guardar PDF emitidos en Storage y recibir fotos compartidas. Todo está en `docs/pendientes.md`.

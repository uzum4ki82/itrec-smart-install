# FASE 4 · Fotografías, calibración y medidas sobre foto

**Objetivo.** Hacer o importar fotos de cada pared, conservar el original, calibrarlas con medidas reales y medir sobre ellas con precisión trazable.

**Dependencias.** FASE 3 (paredes con medidas reales y sincronización). Buckets privados de la FASE 1.

**Riesgos.**
- HEIC no se puede abrir en la mayoría de navegadores. Mitigación: mensaje claro y recomendación de usar JPG.
- Fotos grandes y espacio del dispositivo. Mitigación: copia de trabajo de 2048 px y liberar el original tras subirlo.
- Marcar puntos con el dedo. Mitigación: zoom, arrastre de puntos y controles fuera de la foto.
- Paredes no planas o con objetos delante: la calibración solo vale para el plano de la pared, y la distancia de control lo detecta.

## Criterios de aceptación

| Criterio | Resultado |
| --- | --- |
| Hacer foto con la cámara (Android) o importar varias, asignadas a una pared | Cumplido (E2E con importación; la cámara usa `capture="environment"`) |
| El original se conserva sin modificar y se sube al bucket privado | Cumplido (E2E comprueba original y derivada en Storage) |
| Rechazo de formatos no admitidos y de archivos de más de 25 MB | Cumplido (unitarias y E2E) |
| Calibración con pared completa o con referencia; distancia de control obligatoria | Cumplido |
| Error ≤ 2 cm con marcas de ±2 px (prueba sintética en perspectiva) | Cumplido (unitarias) |
| Calidad buena, revisar o no válida según el error; sin medición si no es válida | Cumplido |
| Medir sobre la foto y guardar la cota | Cumplido (E2E: 200 cm medidos con 200 ± 1 cm) |
| Funciona sin conexión: la foto queda en el dispositivo y se sube después | Cumplido (unitarias de la cola) |
| Borrar foto, pared o habitación borra también sus archivos del servidor | Cumplido (unitarias) |
| Prueba con una foto real de obra | **Pendiente**: hacerla con el móvil de Oscar |

## Pruebas

- `npm test`: 79 unitarias (homografía, calibración, archivos, cola con fotos).
- `npm run test:e2e`: 42 en Android y Windows, 2 omitidas.

## Fuera de alcance (a pendientes)

- Girar o recortar la foto dentro de la app (la orientación EXIF sí se aplica).
- Limpieza periódica de archivos huérfanos si un borrado en Storage falla.

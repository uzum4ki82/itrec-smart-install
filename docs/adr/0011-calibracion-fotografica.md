# ADR 0011 · Calibración fotográfica por homografía con distancia de control

**Contexto.** Medir sobre fotos exige pasar de píxeles a milímetros en el plano de la pared. La perspectiva hace que una regla de tres no sirva. El objetivo es un error máximo de 2 cm en paredes planas.

**Decisión.**
- **Homografía plana por DLT normalizado (Hartley)**, implementada en `src/domain/geometry/homography.ts`, sin OpenCV (ADR 0005). Se calcula a partir de las 4 esquinas de un rectángulo de medidas conocidas: la pared entera (medidas de la FASE 3) o una referencia (puerta, ventana, azulejos) con su posición opcional en la pared.
- **Distancia de control obligatoria.** Con 4 puntos la homografía es exacta por construcción, así que el error de reproyección siempre es 0 y no prueba nada. Por eso el instalador marca una distancia medida con cinta o láser (mínimo 50 cm). La diferencia entre lo calculado y lo medido es el error que se guarda (`calibration_error_mm`):
  - ≤ 20 mm: **buena**;
  - ≤ 50 mm: **revisar**;
  - más de 50 mm: **no válida** (no se puede medir sobre la foto).
- **Coordenadas en píxeles del original ya orientado** (EXIF aplicado). La copia de trabajo JPEG (lado mayor ≤ 2048 px) solo sirve para ver y marcar. El original se sube sin modificar al bucket `photos-original`, que no admite sobrescritura.
- **Cuadrícula de verificación.** La foto calibrada muestra la pared proyectada con líneas cada 50 cm, para que el instalador vea de un vistazo si encaja.
- **Medidas sobre foto** (`measurements.kind = 'dimension'`, `source = 'other'`): son cálculo geométrico, no cinta. La interfaz lo indica, y solo son válidas en el plano de la pared.

**Consecuencias.** Pruebas sintéticas con una cámara en perspectiva: con errores de marcado de ±2 px en una foto de 4000 px, el error se mantiene por debajo de 2 cm en toda la pared. Las fotos se guardan primero en el dispositivo y se suben antes que su fila; al borrar una foto, pared o habitación se borran también sus archivos en Storage.

# Mejora · Calibración rápida midiendo con la cámara (RA)

**Objetivo.** Medir con la cámara del móvil la distancia de control (y, si se quiere, el ancho y el alto de una referencia) para calibrar una foto sin metro, manteniendo el metro como respaldo. Decisión técnica en [ADR 0014](../adr/0014-medicion-con-camara-webxr.md).

**Dependencias.** Chrome para Android con «Servicios de Google Play para RA» (ARCore); HTTPS (la app publicada ya lo es); migración `20261210000006` (añade `ar` a `measurement_source`) aplicada en Supabase **antes** de publicar el código, o el servidor rechazaría las medidas `ar`.

**Compatibilidad del móvil de Oscar.** Samsung Galaxy A51: incluido en la lista oficial de dispositivos ARCore, sin API de profundidad (solo el A51 5G la tiene). La medición usa detección de planos, que no necesita profundidad; sin ella, las paredes lisas y uniformes tardan más en detectarse.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Precisión de ARCore (±1–3 cm, peor de lejos o con poca luz) | Promedio de 15 muestras; avisos de distancia > 3 m, superficie no vertical y punto inestable; aviso de precisión orientativa al calibrar |
| Paredes blancas lisas sin puntos de referencia | Mensaje que pide moverse despacio y buscar textura o luz; el botón «Fijar» no se activa sin superficie estable |
| Navegador o móvil sin WebXR | El botón no aparece; la calibración con cinta sigue igual |
| Confundir una medida AR con una medida verificada | Origen `ar` en la medida y en la calibración, texto «Medida con la cámara (RA)», el instalador la acepta y puede corregirla |
| Base de datos en producción | La migración solo añade un valor al tipo enumerado; no toca datos |

## Criterios de aceptación

| Criterio | Resultado |
| --- | --- |
| Opcional y solo visible en dispositivos compatibles | Cumplido (E2E: sin WebXR no aparece; con WebXR simulado sí) |
| Marcar dos puntos en la pared y obtener la distancia | Cumplido con RA simulada (E2E y unitarias); **pendiente en el A51 real** |
| La medida se propone y el instalador la valida o repite | Cumplido (E2E) |
| Queda registrada como de origen RA | Cumplido (E2E: `measurements.source = 'ar'`, `calibration_points.sources.control = 'ar'`) |
| Respaldo a la calibración manual | Cumplido (E2E de calibración con cinta sin cambios) |
| Error ≤ 2 cm frente a cinta en condiciones controladas | **Solo verificable en el móvil real** |

## Pruebas

- Unitarias nuevas: 15 (geometría 3D, superficie, proyección, validación, sesión simulada, permisos). Total 181.
- E2E: flujo completo con WebXR simulado en Android y Windows. Total 74 (2 omitidas que necesitan Supabase real).
- RLS, lint, compilación, build y comprobación de secretos sin errores.

## Qué solo puede comprobarse en el Galaxy A51

1. Que Chrome ofrece el botón «Medir con la cámara» y abre la cámara en modo RA.
2. Que detecta la pared (plano vertical) en paredes reales, también lisas.
3. La precisión: medir 3–4 distancias conocidas (50 cm – 3 m) con la cámara y con cinta, y anotar la diferencia.
4. Que los botones se ven y responden bien sobre la imagen de la cámara.

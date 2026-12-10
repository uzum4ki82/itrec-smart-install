# ADR 0014 · Medición con la cámara por WebXR (RA) como propuesta validada

**Contexto.** Calibrar una foto exige medidas reales (referencia y distancia de control). Oscar pidió poder usar la cámara del móvil para no depender siempre del metro. Su móvil es un Samsung Galaxy A51, que figura en la [lista oficial de ARCore](https://developers.google.com/ar/devices) sin la API de profundidad (la tiene el A51 5G, no el A51).

**Alternativas.**
1. **WebXR en la PWA** (`immersive-ar` + `hit-test` + `dom-overlay`, Chrome Android con ARCore). Sin dependencias ni coste; misma app y mismo despliegue. Precisión orientativa ±1–3 cm a corta distancia; en paredes lisas sin textura ARCore tarda en detectar el plano.
2. **App nativa con Capacitor + ARCore.** Más control (anclajes, profundidad, cámara de alta resolución), pero exige empaquetar, firmar y distribuir la app Android. Previsto como evolución posterior.
3. **Bibliotecas 3D (three.js) para dibujar la escena.** Innecesarias: la interfaz de RA se dibuja con HTML (dom-overlay) y los puntos se proyectan con matemática propia.

**Decisión.** Opción 1, sin dependencias nuevas (tipos WebXR mínimos declarados en `src/data/ar/webxrMeasure.ts`).
- **Dominio puro** (`src/domain/measurements/arMeasure.ts`): distancia 3D, promedio de 15 muestras del hit-test al fijar un punto (se reinicia si el punto salta más de 3 cm), dispersión, tipo de superficie por la normal (pared/suelo/inclinada), proyección a pantalla y validación (10 cm – 8 m; avisos si no es pared, si se mide a más de 3 m o si el punto «bailaba»).
- **Servicio** (`src/data/ar/webxrMeasure.ts`): detecta compatibilidad (contexto seguro + `navigator.xr.isSessionSupported('immersive-ar')`), abre la sesión dentro de la pulsación y entrega el estado a la interfaz.
- **Interfaz** (`ArMeasureButton`): el botón «Medir con la cámara» solo aparece si el móvil es compatible. Junto a la distancia de control y al ancho/alto de una referencia. La medida se muestra con sus avisos y el instalador decide «Usar esta medida» o repetir; después queda en el campo, editable.
- **Trazabilidad.** Nuevo origen `measurement_source = 'ar'` (migración 0006, solo añade un valor). La calibración guarda `sources` (control, ancho, alto). Si el instalador corrige el número a mano, el origen vuelve a ser cinta.
- **La medida AR es una propuesta.** No cambia los umbrales de calidad, pero si el control se midió con la cámara se avisa de que el error se compara con una medida de ±1–3 cm, y de que la comprobación no es independiente si la referencia también se midió con la cámara.
- **Respaldo.** La calibración con cinta o láser no cambia y sigue siendo la vía por defecto.

**Consecuencias.** Pruebas unitarias del dominio y del servicio con una sesión simulada, y E2E del flujo completo con WebXR simulado. La precisión real, la detección de paredes lisas y el comportamiento del A51 solo se pueden comprobar en el móvil. `public/_headers` permite `xr-spatial-tracking` en el propio origen.

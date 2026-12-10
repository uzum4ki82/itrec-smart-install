-- ITREC Smart Install · Medición con la cámara (RA)
-- Añade el origen 'ar' a las medidas: distancias tomadas con la cámara del móvil (WebXR + ARCore).
-- Solo añade un valor al tipo enumerado: no cambia ni borra datos existentes.
-- Una medida 'ar' es una propuesta que el instalador ha aceptado; su precisión es orientativa
-- (±1–3 cm a corta distancia) y no sustituye a la cinta o el láser en cotas críticas.

alter type public.measurement_source add value if not exists 'ar';

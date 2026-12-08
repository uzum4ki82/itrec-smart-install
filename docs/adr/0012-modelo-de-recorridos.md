# ADR 0012 · Recorridos sobre superficies y vistas como proyecciones

**Contexto.** El editor tiene que mostrar el mismo diseño en una foto en perspectiva, en alzados y en planta, y las mediciones deben ser deterministas y trazables (ADR 0005).

**Decisión.**
- **Única fuente: el modelo en milímetros.** Un elemento está en una pared (`wall_id`, `u_mm`, `v_mm`) o en techo/suelo (`x_mm`, `y_mm`). Un recorrido es una lista JSON de puntos del mismo tipo (`routes.path`). Las vistas solo proyectan: alzados con el desarrollo del perímetro, planta con las coordenadas de planta, foto con la homografía de la calibración (pared → foto) y su inversa para los toques.
- **Longitud por la superficie.** Entre dos puntos de pared, distancia en el desarrollo (sigue las esquinas; si la habitación cierra, por el camino más corto). Entre techo y techo, distancia en planta. El paso pared↔techo/suelo solo vale en el borde (tolerancia 15 mm). Un tramo que atravesaría el aire se marca como no válido y bloquea el recorrido.
- **Ayudas de dibujo, no estimaciones:** rejilla de 1 cm, enderezado de tramos a menos de 8° de la horizontal o vertical, y enganche al borde de pared a menos de 15 cm. Las posiciones se pueden escribir en centímetros.
- **Deshacer/rehacer con órdenes** que actúan a través de los repositorios y la cola de sincronización. Deshacer un borrado vuelve a insertar la fila con el mismo id.
- Lo dibujado por el instalador es `user_created` + `accepted`. Las propuestas de IA (FASE 6) llegarán como `proposed` y no contarán hasta que el instalador las acepte.

**Consecuencias.** Las tres vistas no pueden divergir, y la medición de la FASE 8 parte de las mismas funciones. Mientras la habitación no tenga todas las paredes medidas y un contorno que cierre, el editor lo avisa y las longitudes no atajan por la esquina abierta.

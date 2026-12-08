# ADR 0005 · Coordenadas reales de pared en mm como única fuente

**Contexto.** La foto anotada y el plano 2D deben estar sincronizados y las mediciones deben ser trazables.

**Decisión.** Cada elemento se guarda una sola vez en coordenadas reales: `(u, v)` en mm sobre su pared o `(x, y)` en mm sobre techo/suelo. La foto guarda una homografía pared→imagen; el plano es otra proyección del mismo dato. Los recorridos son polilíneas de nodos en esas coordenadas.

**Consecuencias.** La sincronización entre vistas es por construcción. Una foto sin calibrar no puede usarse para medir.

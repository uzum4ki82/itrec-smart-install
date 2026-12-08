# FASE 7 · Optimización de recorridos

**Objetivo.** Proponer varias alternativas de recorrido entre dos elementos y compararlas con criterios distintos de la distancia: roza, canalización, material, complejidad de ejecución y accesibilidad para mantenimiento. La elección y el dibujo final son siempre del instalador.

**Dependencias.** FASE 5 (geometría de la habitación, `measureRoute`, avisos de diseño y comandos con deshacer).

**Riesgos.**
- Proponer una roza en un elemento estructural. Mitigación: pared marcada como estructural, cualquier alternativa con tubo empotrado en ella se bloquea. Si no se sabe, se avisa.
- Proponer rozas en el forjado. Mitigación: ir por el techo con tubo empotrado y sin falso techo se bloquea («sin revisión técnica»).
- Heurísticas tomadas por norma. Mitigación: la banda superior (30 cm bajo el techo), las holguras junto a puertas y ventanas y la equivalencia de una curva en tubo son **parámetros de diseño de la herramienta**, no requisitos del REBT, y así se documenta en el código.
- Puertas y ventanas sin tamaño. Hoy son puntos: el aviso usa una holgura fija (60 cm). Queda pendiente pasarlas a rectángulos.

## Qué se ha hecho

- **Motor** `src/domain/installation/routeOptions.ts` (puro y determinista):
  - Entre dos puntos de pared: banda horizontal superior, L vertical-horizontal, L horizontal-vertical, por el techo y por el suelo (en L sobre la planta).
  - De pared a techo o suelo y al revés: subida o bajada perpendicular y L en planta. Entre puntos del techo: recta y en L.
  - Para cada alternativa calcula canalización, roza (solo si es empotrada), tramos por techo y suelo, curvas, paredes atravesadas (por el camino más corto del perímetro), accesibilidad posterior (superficie, canaleta o falso techo) y avisos: estructural (bloquea), estructura desconocida, forjado (bloquea), suelo, paso junto a puertas, ventanas, obstáculos, zonas a inspeccionar o mecanismos existentes, y tramos inclinados.
  - `bestByCriterion` marca la mejor alternativa **viable** para cada criterio; las bloqueadas no se recomiendan nunca.
- **Editor**: al seleccionar un elemento aparece «Proponer recorrido»: destino, canalización y «Hay falso techo registrable». Cada alternativa muestra sus cifras, sus avisos y en qué criterios es la mejor. «Usar esta» crea el recorrido enlazado a los dos elementos y al circuito, con deshacer. Las bloqueadas no se pueden usar.

## Criterios de aceptación

| Criterio | Resultado |
| --- | --- |
| Varias alternativas con criterios distintos de la distancia | Cumplido (5 criterios) |
| Longitudes por geometría determinista | Cumplido (unitarias con valores exactos) |
| Nunca se recomienda roza en pared estructural ni en forjado sin falso techo | Cumplido (bloqueo y prueba) |
| La propuesta no se dibuja sin la elección del instalador y se puede deshacer | Cumplido (E2E) |
| El recorrido elegido queda enlazado a sus elementos y se sincroniza | Cumplido (E2E) |

## Pruebas

- Unitarias: `routeOptions.test.ts` (9 casos: simplificación, longitudes, estructural, desconocida, falso techo, canaleta, paredes atravesadas, aviso junto a puerta, pared↔techo y techo↔techo). Total: 117 unitarias.
- E2E: «propone alternativas de recorrido entre dos elementos y usa la elegida» en Android y Windows. Total: 52 E2E (2 omitidas, que necesitan Supabase real).
- Lint, compilación y build sin errores.

## Limitaciones

- No se consideran aún las instalaciones de otros oficios ni las distancias normativas entre canalizaciones (se verificarán con las tablas del REBT).
- Puertas y ventanas son puntos; sin ancho ni alto.
- Los parámetros de diseño son fijos en el código; se podrán configurar en Ajustes.

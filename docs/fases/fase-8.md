# FASE 8 · Mediciones y materiales

**Objetivo.** Calcular, con la geometría de lo aceptado, las cantidades del proyecto: rozas, canalizaciones, conductores por circuito, sección y función, cajas, mecanismos y accesorios. Cada cantidad queda enlazada a los elementos y recorridos que la generan.

**Dependencias.** FASE 5 (elementos, recorridos y circuitos), FASE 7 (`surfaceBreakdown`, compartido con las alternativas de recorrido).

**Riesgos.**
- Contar propuestas de IA como cantidades. Mitigación: solo cuenta `status = accepted`; las propuestas se avisan.
- Multiplicadores genéricos de cable. Mitigación: cable = nº de conductores del circuito (fases + neutro + protección) × longitud real del recorrido + reserva de conexión por extremo, separada y visible.
- Datos que faltan (circuito sin sección, recorrido sin circuito, tubo sin diámetro). Mitigación: no se inventa: no se calcula y se avisa.
- Reglas deducidas tomadas por dibujo. Mitigación: las líneas deducidas (caja de cada enchufe o interruptor en pared si no está dibujada; un accesorio por cambio de dirección en canalización vista) se marcan como «Deducido» con su regla.

## Qué se ha hecho

- **Motor** `src/domain/quantities/takeoff.ts` (puro): por cada línea da cantidad geométrica, reserva, instalada (geométrica + reserva), desperdicio (porcentaje configurable por categoría, 0 por defecto) y compra (redondeada al metro o a la unidad; la unidad de venta llega con el catálogo en la FASE 9), y la lista de orígenes con lo que aporta cada uno.
  - Rozas: solo con tubo empotrado, separadas en pared y suelo. El tubo empotrado por techo no suma roza y se avisa de confirmar el falso techo (si no lo hay, sería rozar el forjado).
  - Canalizaciones: por tipo y diámetro.
  - Conductores: por sección y función (fase, neutro, protección), con 20 cm de reserva por extremo (parámetro de trabajo, no reglamentario).
  - Cajas de registro, cajas de mecanismo, enchufes, interruptores, puntos de luz, puntos de alimentación y cuadros.
  - Avisos: propuestas sin revisar, recorridos inválidos, sin circuito, circuitos sin sección, tubos sin diámetro y tubo empotrado por techo.
- **Pantalla** `/proyectos/:id/mediciones` («Ver mediciones» en la ficha del proyecto): avisos de datos que faltan, líneas por categoría con el desglose y «Origen», que enlaza al editor de la habitación.

## Criterios de aceptación

| Criterio | Resultado |
| --- | --- |
| Metros de roza, tubo y canaleta | Cumplido |
| Cable por circuito, sección, conductor y recorrido real | Cumplido |
| Número de cajas, mecanismos y accesorios | Cumplido |
| Distinguir geométrica, reserva/desperdicio, instalada y compra | Cumplido |
| Cada cantidad enlazada a lo que la genera | Cumplido (unitarias y E2E) |
| Solo cuenta lo aceptado | Cumplido |

## Pruebas

- Unitarias: `takeoff.test.ts` (7 casos). Total: 124.
- E2E: «calcula las mediciones del proyecto con su origen» en Android y Windows. Total: 54 (2 omitidas, que necesitan Supabase real).
- Lint, compilación y build sin errores.

## Limitaciones

- No se comprueban intensidades admisibles, caídas de tensión ni protecciones: requieren las tablas del REBT verificadas (pendiente).
- El cable entre habitaciones y hasta el cuadro solo se mide si está dibujado como recorrido.
- Material auxiliar (abrazaderas, tacos, yeso) y unidades de venta: con el catálogo (FASE 9).
- Las esquinas que un recorrido dobla sin un punto dibujado no cuentan como curva.

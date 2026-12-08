# FASE 3 · Clientes, proyectos, habitaciones y paredes

**Objetivo.** Gestión real de clientes y proyectos con habitaciones, paredes medidas e historial de versiones, funcionando con conexión intermitente.

**Dependencias.** FASE 1 (esquema y RLS) y FASE 2 (acceso). Migración 0004 aplicada en Supabase. Sin cambios de esquema en esta fase.

**Riesgos.** Conflictos de edición entre dispositivos (mitigado: control de versión y aviso al usuario). Pruebas contra el Supabase real limitadas desde el entorno de desarrollo (mitigado: servidor REST simulado en E2E y pruebas RLS locales).

## Criterios de aceptación

| Criterio | Resultado |
| --- | --- |
| Clientes: crear, editar (guardado automático), buscar, archivar y recuperar | Cumplido (E2E) |
| Proyectos: crear con código automático, editar, cambiar estado, observaciones, filtrar, archivar y recuperar | Cumplido (E2E) |
| Habitaciones con paredes A, B, C… creadas de una vez; altura del techo heredada por las paredes | Cumplido (E2E) |
| Medidas en mm, introducidas en cm, m o mm; vacío = sin medir; valores no válidos se rechazan junto al campo | Cumplido (unitarias y E2E) |
| Eliminar pared o habitación solo tras confirmar nombrándola; borrado en cascada en el servidor | Cumplido (unitarias y E2E) |
| Versiones inmutables con instantánea del proyecto, numeradas sin repetirse | Cumplido (unitarias y E2E) |
| Crear un proyecto sin red y verlo en el servidor al reconectar | Cumplido (E2E con red cortada) |
| Un cambio hecho en otro dispositivo no se pisa en silencio | Cumplido (unitarias) |
| Un usuario no ve ni modifica datos de otro | Cumplido (`npm run test:rls`, sin cambios de esquema) |
| Datos de empresa e IVA por defecto en Ajustes | Cumplido (E2E) |
| Carga por pantallas: ningún bloque JS supera 500 kB | Cumplido (mayor: React, 315 kB) |
| Prueba con la cuenta real de Oscar en Supabase | **Pendiente**: el entorno de desarrollo no alcanza Supabase; hacerlo desde su equipo |

## Pruebas

- `npm test`: 62 pruebas unitarias (antes 31).
- `npm run test:e2e`: 38 pruebas en Android y Windows, 2 omitidas (servidor real).
- `npm run test:rls`: superadas.

## Decisiones

- ADR 0010: detalle de la sincronización.
- La antigua pantalla suelta «Habitaciones» (`/habitaciones`) pasa a estar dentro de cada proyecto (`/proyectos/:id/habitaciones/:id`), porque una habitación siempre pertenece a un proyecto.
- Proyectos y clientes no se borran en el MVP: se archivan (evita perder historial y presupuestos vinculados).
- Si se pierde la red antes de que la app quede guardada en el dispositivo, la pantalla explica qué pasa y ofrece reintentar; además, las pantallas se descargan en segundo plano al arrancar.

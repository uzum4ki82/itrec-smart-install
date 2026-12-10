# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versionado semántico.

## [0.13.0] - 2026-12-10 · Medir con la cámara (RA)

### Añadido
- «Medir con la cámara» en la calibración de fotos: distancia de control y ancho/alto de la referencia con WebXR (Chrome Android + ARCore). Solo aparece en móviles compatibles; el metro sigue como respaldo.
- Origen `ar` en las medidas (migración 0006) y origen de cada medida en la calibración guardada.
- ADR 0014 y `docs/fases/medicion-camara.md`.

### Cambiado
- `public/_headers` permite `xr-spatial-tracking` en el propio origen.

## [0.12.0] - 2026-12-08 · FASE 12: pruebas y optimización

### Añadido
- Diámetro mínimo del tubo según la ITC-BT-21 (tablas 2 y 5): mínimo visible en el editor y aviso en el editor y en mediciones.
- Ajustes: condiciones comerciales por defecto y validez de los presupuestos en días (migración 0005).
- Pruebas E2E de accesibilidad y uso táctil en las pantallas principales.

### Cambiado
- Las tareas no incluidas en el MVP quedan marcadas «tras el MVP» en `docs/pendientes.md`.

## [0.11.0] - 2026-12-08 · FASE 11: PWA y Android

### Añadido
- Ajustes → Aplicación: versión, estado de instalación, espacio usado, «Instalar en este dispositivo» y «Proteger los datos sin conexión».
- Accesos directos en el icono (Nuevo proyecto, Proyectos, Presupuestos) e `id` en el manifest.
- Almacenamiento persistente al abrir la app instalada.
- Cabeceras de seguridad y caché para el alojamiento (`public/_headers`) y guía `docs/instalar.md`.

## [0.10.0] - 2026-12-08 · FASE 10: documentos PDF

### Añadido
- Generador PDF propio, sin dependencias (ADR 0013), con logotipo, datos de empresa, aviso REBT y número de página.
- Presupuesto en PDF (los borradores se marcan como tales), mediciones, listado de materiales, planos con fotos anotadas e informe del proyecto.
- Tarjeta «Documentos PDF» en la ficha del proyecto, «Descargar PDF» en cada presupuesto y pantalla `/documentos`.

## [0.9.1] - 2026-12-08 · Revisión normativa de parámetros

### Añadido
- Comprobaciones de la ITC-BT-21 con su cita: obligaciones de 3 curvas como máximo entre registros y 15 m entre registros; recomendación de horizontales empotradas a 50 cm como máximo de suelo o techo.
- Alternativa «Banda horizontal inferior».
- `docs/parametros-normativos.md`, con cada parámetro clasificado como obligación, recomendación o parámetro de la herramienta.
- `docs/ia-proveedor.md`, con la comparación de coste entre Claude y OpenAI.

### Cambiado
- Las curvas cuentan también las esquinas que dobla el tubo.
- La banda horizontal nunca pasa de 50 cm.
- El modelo por defecto de la IA es Claude Haiku 5.5, el más económico.

## [0.9.0] - 2026-12-08 · FASE 9: catálogo y presupuestos

### Añadido
- Catálogo de materiales y proveedores (vacío, editable, importación CSV con errores por línea, margen sobre venta).
- Presupuestos desde las mediciones: partidas con origen, material del catálogo, cantidad de compra en la unidad de venta, mano de obra, desplazamientos, gastos, descuentos, IVA, validez y condiciones.
- Totales en céntimos con redondeo único por importe.
- Emisión con versión fija del proyecto, presupuesto bloqueado, aceptado/rechazado y revisiones.

## [0.8.0] - 2026-12-08 · FASE 8: mediciones

### Añadido
- Mediciones del proyecto (`/proyectos/:id/mediciones`): rozas, canalizaciones por tipo y diámetro, conductores por sección y función, cajas, mecanismos y accesorios, solo con lo aceptado.
- Cada línea separa cantidad geométrica, reserva, instalada, desperdicio y compra, y enlaza a los elementos y recorridos de origen.
- Avisos de datos que faltan: recorridos sin circuito, circuitos sin sección, tubos sin diámetro, propuestas sin revisar y tubo empotrado por techo.

### Cambiado
- El reparto de longitudes entre paredes, techo y suelo se comparte entre las alternativas de recorrido y las mediciones.

## [0.7.0] - 2026-12-08 · FASE 7: optimización de recorridos

### Añadido
- Alternativas de recorrido entre dos elementos (banda superior, en L, por techo, por suelo) con canalización, roza, curvas, paredes, accesibilidad y avisos.
- Mejor alternativa por criterio: menos roza, menos canalización, menos material, más sencilla y más accesible. Las no viables (pared estructural, forjado sin falso techo) se muestran pero no se pueden usar.
- «Usar esta» crea el recorrido enlazado a los dos elementos, con deshacer.

## [0.6.0] - 2026-12-08 · FASE 6: IA intercambiable

### Añadido
- Contrato de análisis de fotos validado con Zod, sin campos de medida, compartido por servidor y cliente.
- Edge Function `analyze-photo` con proveedor intercambiable, límite diario y registro en `ai_analyses` (no desplegada; proveedor sin activar).
- Propuestas de IA en el editor: en morado, con confianza, sin contar hasta aceptarlas; aceptar o rechazar una a una o todas, con deshacer.

## [0.5.0] - 2026-12-08 · FASE 5: motor geométrico y editor

### Añadido
- Editor por habitación con tres vistas sincronizadas: alzados desarrollados, planta (techo o suelo) y foto calibrada (ADR 0012).
- Elementos (enchufes, interruptores, puntos de luz, cajas, alimentación, cuadro, puertas, ventanas, obstáculos, zonas a inspeccionar) y recorridos (tubo empotrado, tubo en superficie, canaleta) con diámetro y circuito.
- Longitud de recorridos por geometría (paredes desarrolladas, esquinas, techo) y avisos de roza en pared estructural o desconocida.
- Deshacer y rehacer (también con Ctrl+Z / Ctrl+Y).
- Circuitos del proyecto con código, descripción y sección.
- Las versiones del proyecto guardan fotos calibradas, circuitos, elementos y recorridos.

### Cambiado
- El visor de fotos sirve también para planos (sin foto de fondo) y ajusta su altura al dibujo.

## [0.4.0] - 2026-12-08 · FASE 4: fotografías y calibración

### Añadido
- Fotos por pared: hacer con la cámara o importar varias; el original se conserva intacto y se usa una copia de trabajo de 2048 px.
- Calibración por homografía (DLT normalizado) con la pared entera o una referencia, y distancia de control con cinta: error y calidad (buena ≤ 2 cm, revisar ≤ 5 cm, no válida). Cuadrícula de 50 cm para verificar (ADR 0011).
- Medidas sobre la foto calibrada, guardadas como cálculo geométrico.
- Visor con zoom (rueda, pellizco y botones), desplazamiento y puntos arrastrables.
- Pantallas «Captura fotográfica» (elegir pared) y «Mediciones» (estado de cada pared).
- Fotos sin conexión: se guardan en el dispositivo y se suben antes que su fila; al borrar se eliminan sus archivos del servidor.

### Cambiado
- Medidas mostradas con precisión de 0,1 mm en cualquier unidad.

## [0.3.0] - 2026-12-08 · FASE 3: clientes, proyectos, habitaciones y paredes

### Añadido
- Clientes: alta, ficha con guardado automático, búsqueda, archivo y proyectos del cliente.
- Proyectos: alta con código automático `AAAA-NNN`, estado, tipo de instalación, dirección, observaciones, filtros y archivo.
- Habitaciones con sus paredes (A, B, C…), altura del techo y medidas reales en mm introducidas en cm, m o mm; aviso en paredes estructurales.
- Versiones inmutables del proyecto con instantánea y motivo.
- Datos de empresa e IVA por defecto en Ajustes.
- Funcionamiento sin conexión: base local Dexie por usuario, cola de envío ordenada, control de versión, conflictos visibles y rechazos descartables (ADR 0010).
- Indicador de cambios pendientes en la cabecera y panel de sincronización en Inicio.
- Pantalla de error con «Reintentar» si una pantalla no se puede cargar.
- Pruebas: 62 unitarias y 38 E2E (servidor REST simulado, incluida la reconexión).

### Cambiado
- Carga por pantallas y librerías en bloques separados (el bloque inicial pasa de 750 kB a 39 kB más librerías cacheables).
- «Habitaciones» deja de ser una pantalla suelta y pasa a estar dentro de cada proyecto.
- Supabase remoto: aplicada la migración 0004 (26 índices compuestos `(clave_padre, owner_id)` en lugar de 24 índices de una columna). El asesor de rendimiento ya no señala claves foráneas sin índice.

## [0.2.0] - 2026-12-08 · FASE 2: identidad ITREC y acceso

### Añadido
- Logotipo oficial de ITREC (versión original y versión clara para fondos azul marino) e iconos PWA generados a partir del símbolo.
- Tokens de color extraídos del logotipo (valores aproximados): azul marino `#183250` y azul eléctrico `#148ACE`, con derivados para cumplir WCAG AA. Prueba automática de contraste sobre `index.css`.
- Componentes base: `Button`, `TextField` (etiqueta visible, errores asociados), `Alert`.
- Acceso con Supabase Auth: inicio de sesión, solicitud de enlace para restablecer la contraseña, pantalla de contraseña nueva, cierre de sesión en Ajustes y rutas protegidas con retorno a la ruta pedida (`?volver=`, solo rutas internas).
- Mensajes de error de autenticación en español, sin culpar al usuario (sin red, credenciales, límite de intentos, servidor).
- Pruebas: 31 unitarias y 26 E2E (Android y Windows) con servidor de autenticación simulado; prueba opcional contra Supabase real (`E2E_REAL_SUPABASE=1`).

### Cambiado
- Navegación con el logotipo oficial y marcador de sección activa en azul eléctrico.
- Configuración de TypeScript separada para pruebas (`tsconfig.test.json`), de modo que el código de la app no ve tipos de Node.

### Corregido
- Tras cerrar sesión voluntariamente ya no se añade `?volver=` a la pantalla de acceso.

## [0.1.0] - 2026-12-08 · FASE 1: base técnica

### Añadido
- Proyecto Vite 8 + React 19 + TypeScript 6.0.3 estricto + Tailwind CSS 4 con tokens provisionales ITREC.
- ESLint con regla que impide que `src/domain` importe UI, red o almacenamiento.
- Armazón de la app: 14 pantallas registradas, navegación inferior en Android y lateral en Windows, indicador de conexión, aviso de actualización de la PWA. Las pantallas no implementadas muestran la fase en la que estarán disponibles.
- PWA: manifest, iconos provisionales y service worker (Workbox) sin caché de datos de Supabase.
- Proyecto Supabase dedicado `itrec-smart-install` (eu-west-3, plan gratuito).
- Migraciones: 17 tablas en `public` + `auth.users`, 15 enums, restricciones, índices, RLS en todas las tablas y 3 buckets privados con políticas por carpeta de usuario.
- Pruebas de RLS con dos usuarios sobre PostgreSQL local (`npm run test:rls`).
- Generador de tipos TypeScript desde las migraciones (`npm run gen:types`).
- Detección automática de secretos (`npm run check:secrets`).
- Pruebas unitarias (Vitest) y E2E (Playwright, Android y Windows).
- Documentación: README, ADR 0001–0008, pendientes y registro de errores.

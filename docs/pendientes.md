# Tareas pendientes

| Tema | Detalle | Responsable | Fase |
| --- | --- | --- | --- |
| Prueba real de acceso | Ejecutar `E2E_REAL_SUPABASE=1 npm run test:e2e` desde un equipo con acceso a Supabase | Claude / Oscar | 2 |
| Prueba real de la FASE 3 | Crear un proyecto con la cuenta real (con y sin red) y comprobar que aparece en Supabase | Oscar | 3 |
| Descarga incremental | Pasar de descarga completa a incremental con borrados registrados cuando crezca el volumen (fotos) | Claude | 4 |
| Alojamiento | Elegir dónde publicar (recomendado Cloudflare Pages gratis); después añadir la URL en Supabase → Authentication → URL Configuration | Oscar | 11 |
| Tablas normativas | Verificar ITC-BT-19/21/25/26/27 contra el BOE consolidado; versionarlas | Claude | 5 |
| Clave de IA | Recomendado Claude Haiku 5.5 (ver docs/ia-proveedor.md): aprobar 5 $ de crédito, obtener clave; después desplegar `analyze-photo` y guardar los secretos | Oscar / Claude | 6 |
| Integración continua | Valorar GitHub Actions (consume minutos del plan) | Oscar | — |
| Plan de Supabase | Valorar plan de pago y copias de seguridad antes del uso real | Oscar | antes del piloto |
| TypeScript 7 | Migrar cuando typescript-eslint lo soporte | Claude | — |
| Prueba real de fotos | Fotografiar una pared real, calibrarla y comprobar una medida con cinta | Oscar | 4 |
| Girar y recortar fotos | Hoy solo se aplica la orientación EXIF | Claude | tras el MVP |
| Archivos huérfanos | Tarea que borre en Storage archivos sin fila (si un borrado falla) | Claude | tras el MVP |
| Prueba real del editor | Dibujar una habitación real en el móvil (alzados, planta y foto) | Oscar | 5 |
| Puertas y ventanas con tamaño | Hoy son puntos; pasar a rectángulos con ancho y alto y evitar rozas a través de ellas | Claude | 7 |
| Cambios pendientes a elementos borrados | Si un recorrido tiene un cambio sin enviar que apunta a un elemento ya borrado, el servidor lo rechaza (se puede descartar en Inicio) | Claude | tras el MVP |
| Comprobar la Edge Function | `deno check` y prueba real de `analyze-photo` (este entorno no tiene Deno ni proveedor) | Claude | 6 |
| Parámetros de diseño configurables | Banda superior (30 cm), holguras junto a huecos y equivalencia de curvas: pasarlos a Ajustes | Claude | tras el MVP |
| Separación entre canalizaciones | Añadir distancias a otras instalaciones cuando estén verificadas las tablas del REBT | Claude | 8 |
| Dimensionamiento eléctrico | Intensidad admisible, caída de tensión y protecciones por circuito con tablas del REBT verificadas | Claude | tras el MVP |
| Material auxiliar | Abrazaderas, tacos, yeso, bornas: desde el catálogo con reglas editables | Claude | 9 |
| Prueba real del presupuesto | Cargar el catálogo real de ITREC (CSV) y emitir un presupuesto de prueba | Oscar | 9 |
| Cotejo de tablas 2 y 5 (ITC-BT-21) | Comprobar los diámetros mínimos incorporados contra el PDF del BOE (en especial 4 y 6 mm² con 4–5 conductores) | Oscar / Claude | 12 |
| Tablas ITC-BT-25 | Circuitos mínimos de vivienda, secciones y protecciones: verificar contra el BOE e incorporarlas (requiere indicar el tipo de circuito C1–C12) | Claude | — |
| Separación de 3 cm (ITC-BT-20) | Cuando se dibujen otras instalaciones, comprobar la separación | Claude | — |
| Prueba real de documentos | Descargar informe, planos y presupuesto en el móvil y en Windows, e imprimir uno | Oscar | 10 |
| Guardar documentos | Subir los PDF emitidos a Storage (tabla `documents`) para conservarlos con su versión | Claude | tras el MVP |
| Prueba real en Android | Instalar la PWA en el móvil, trabajar sin cobertura y comprobar la sincronización al volver | Oscar | 11 |
| Fotos compartidas | Recibir fotos desde la galería con «Compartir» (Web Share Target) | Claude | — |
| Prueba real de la medición con cámara | En el Galaxy A51: abrir la RA, detectar la pared y comparar 3–4 medidas con cinta (ver docs/fases/medicion-camara.md) | Oscar | 0.13 |
| Medir paredes con la cámara | Ofrecer «Medir con la cámara» también en la longitud y altura de cada pared | Claude | tras la prueba real |

# Registro de errores y avisos

| Fecha | Descripción | Causa | Estado |
| --- | --- | --- | --- |
| 2026-12-08 | `npm audit`: 2 avisos moderados en `glob`/`minimatch` | Dependencias de desarrollo (cadena de herramientas de build); no llegan al bundle de producción (`npm audit --omit=dev` = 0) | Vigilado; no aplicar `--force` |
| 2026-12-08 | Asesor de rendimiento de Supabase: 26 claves foráneas compuestas sin índice | Los índices eran de una columna | Corregido en la migración 0004, aplicada en Supabase el 2026-12-08 desde el editor SQL (la confirmación del MCP no llegaba al usuario) |
| 2026-12-08 | La navegación lateral de escritorio no era localizable por su nombre accesible | `aria-label` estaba en `<aside>` en lugar de en `<nav>` (detectado por E2E) | Corregido |
| 2026-12-08 | Insignia de conexión con poco contraste sobre la cabecera azul en Android | Colores pensados para fondo claro | Corregido |
| 2026-12-08 | Tras «Cerrar sesión» la pantalla de acceso mostraba `?volver=/ajustes` | La ruta protegida redirigía antes que la navegación explícita | Corregido (FASE 2) |
| 2026-12-08 | El entorno de desarrollo en la nube no alcanza `*.supabase.co` desde el navegador de pruebas (proxy) | Restricción de red del entorno, no de la app | La prueba contra Supabase real es opcional (`E2E_REAL_SUPABASE=1`) |
| 2026-12-08 | Sin red, navegar a una pantalla aún no descargada mostraba un error técnico | Carga diferida por rutas antes de que el service worker controle la página | Descarga en segundo plano de todas las pantallas al arrancar y pantalla de error con «Reintentar» |
| 2026-12-08 | El esqueleto de carga era invisible | Mismo color que el fondo | Color de borde |
| 2026-12-08 | En Android, el plano desbordaba la pantalla en horizontal | `aspect-ratio` con altura mínima ensanchaba el visor dentro de la rejilla | Altura calculada por JavaScript y columna `minmax(0, 1fr)` |
| 2026-12-08 | Rótulos de pared encima de la línea superior del alzado | Texto anclado por arriba | Anclaje por la base del texto |
| 2026-12-08 | Las descargas de PDF con tildes o «ñ» en el nombre se guardaban como «download» | Chromium descarta el nombre de una descarga `blob:` que no es ASCII | Nombres de archivo sin tildes (FASE 10) |
| 2026-12-08 | Una transcripción de la ITC-BT-21 (tabla 5) difiere de otras dos en 4 y 6 mm² | Texto extraído por columnas de un PDF | Se usan los valores coincidentes de dos fuentes; pendiente cotejo con el BOE |

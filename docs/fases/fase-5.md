# FASE 5 · Motor geométrico y editor (foto anotada y plano 2D)

**Objetivo.** Dibujar la instalación de cada habitación (mecanismos, puntos de luz, cajas, recorridos y circuitos) en tres vistas sincronizadas, con longitudes calculadas por geometría determinista, avisos de diseño y deshacer/rehacer.

**Dependencias.** FASE 3 (habitaciones y paredes con medidas reales), FASE 4 (fotos calibradas con homografía). Tablas `circuits`, `elements` y `routes` de la FASE 1 (sin cambios de esquema).

**Riesgos.**
- Paredes sin medir o contorno que no cierra: el plano no sería a escala. Mitigación: avisos visibles y longitudes que no atajan por una esquina que no cierra.
- Precisión del dedo a escala de habitación (1 px ≈ 2 cm en un móvil). Mitigación: zoom, rejilla de 1 cm, enderezado automático de tramos casi rectos y posición editable en centímetros.
- Rozas en elementos estructurales o con instalaciones ocultas. Mitigación: avisos de bloqueo y de inspección (no son una certificación del REBT).
- Deshacer después de sincronizar. Mitigación: cada orden se aplica a través de la cola de sincronización (deshacer un borrado vuelve a crear la fila con el mismo id).

## Qué se ha hecho

- **Motor geométrico** (`src/domain/installation/`):
  - `roomLayout`: planta de la habitación a partir de sus paredes (encadenadas a 90° si no tienen coordenadas), perímetro, error de cierre y paredes sin medir.
  - `routePath`: recorridos como lista de puntos en pared (u, v) o en techo/suelo (x, y). La longitud es la suma de sus tramos por la superficie (desarrollo de paredes, esquinas incluidas; paso pared↔techo solo por el borde superior).
  - `views`: proyección a alzados desarrollados y a planta, tramos que cruzan el cierre del perímetro, pared más cercana, ángulos de tramos.
  - `rules`: avisos de bloqueo (roza en pared estructural, tramos que no se apoyan en una superficie), de revisión (pared de carácter estructural desconocido) e informativos (rozas inclinadas como buena práctica, instalaciones ocultas).
- **Datos**: circuitos, elementos y recorridos en la base local (Dexie v3) y en la sincronización. Lo que dibuja el instalador nace `origin = user_created`, `status = accepted` y firmado por él (el servidor vuelve a sellar la validación). Borrar una pared borra sus elementos; borrar una habitación, también sus recorridos; borrar un elemento desconecta los recorridos; borrar un circuito deja sus elementos sin circuito.
- **Editor por habitación** (`/proyectos/:p/habitaciones/:h/editor`):
  - Vistas **Alzados** (paredes desarrolladas a escala), **Planta** (techo o suelo) y **Foto** (foto calibrada; lo dibujado se proyecta con la homografía y los toques vuelven a la pared con su inversa).
  - Herramientas: seleccionar, añadir elemento (12 tipos), trazar recorrido (tubo empotrado, tubo en superficie o canaleta, diámetro, circuito). Un recorrido empezado o terminado sobre un elemento queda conectado y lo sigue al moverlo.
  - Panel de propiedades con posición editable en cm, longitud del recorrido, tramos no válidos y avisos.
  - Deshacer y rehacer (botones y Ctrl+Z / Ctrl+Y), hasta 100 pasos por sesión de editor.
  - Resumen de la habitación: elementos por tipo y metros por canalización (longitud geométrica, sin holguras).
- **Circuitos** en la ficha del proyecto: código, descripción y sección elegida por el instalador (sin comprobación eléctrica todavía).
- Pantallas del menú **Editor de planos 2D** y **Editor de fotografías**: elegir habitación.
- Las versiones del proyecto incluyen ya fotos (calibración), circuitos, elementos y recorridos (esquema 2; las de esquema 1 se siguen leyendo).

## Criterios de aceptación

| Criterio | Resultado |
| --- | --- |
| Dos vistas sincronizadas: foto anotada y plano 2D a escala | Cumplido: tres vistas (alzados, planta, foto) sobre el mismo modelo (E2E) |
| Crear, mover, editar, conectar y eliminar elementos y recorridos | Cumplido (E2E y unitarias) |
| Deshacer y rehacer, también tras sincronizar | Cumplido (unitarias con servidor simulado y E2E) |
| Longitud = suma de tramos, calculada por geometría, no por IA | Cumplido (unitarias: tramos, esquinas, techo, cierre) |
| Avisos de rozas en paredes estructurales o desconocidas, sin afirmar cumplimiento del REBT | Cumplido |
| Funciona sin conexión y sincroniza | Cumplido (cola de salida; E2E comprueba filas en el servidor) |
| Uso en móvil Android | Cumplido en emulación Pixel 7; **pendiente** prueba en el móvil de Oscar |

## Pruebas

- `npm test`: 104 unitarias (motor geométrico, vistas, repositorios, deshacer/rehacer, sincronización de diseño, instantáneas).
- `npm run test:e2e`: 48 pruebas en Android y Windows (3 nuevas del editor: alzados con deshacer/rehacer, planta con bajada por pared, dibujo sobre foto calibrada).
- `npm run lint`, `npm run build` sin errores.

## Límites conocidos

- Puertas y ventanas son puntos, todavía no rectángulos con ancho y alto.
- La sección del circuito es una elección del instalador: intensidades, caídas de tensión y protecciones llegan con las tablas normativas verificadas.
- Las medidas de compra (holguras, reservas, conductores por circuito) se calculan en la FASE 8.

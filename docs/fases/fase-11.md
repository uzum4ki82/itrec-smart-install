# FASE 11 · PWA y Android

**Objetivo.** Que la app se instale y trabaje como una aplicación en Android y Windows, sin Google Play, y que soporte bien la conexión intermitente.

**Dependencias.** `vite-plugin-pwa` (FASE 1), offline-first con Dexie (FASE 3), cámara (FASE 4). Publicar en una URL HTTPS requiere la autorización de Oscar (alojamiento pendiente de decidir).

**Riesgos.**
- Pérdida de datos sin conexión si el navegador libera espacio. Mitigación: almacenamiento persistente (automático al estar instalada; botón en Ajustes) y aviso del espacio usado.
- Actualización que recarga con trabajo a medias. Mitigación: la actualización solo se aplica cuando el usuario la pide (ya existía).
- Publicar sin autorización o con un plan que no permite uso comercial. Mitigación: decisión de Oscar; el plan gratuito de Vercel es solo para uso no comercial.

## Qué se ha hecho

- Manifest con `id`, categorías y accesos directos (Nuevo proyecto, Proyectos, Presupuestos).
- `src/lib/pwa.ts`: captura del aviso de instalación de Chrome/Edge, detección de app instalada, almacenamiento persistente y uso de espacio.
- **Ajustes → Aplicación**: versión, si está instalada, espacio usado, botones «Instalar en este dispositivo» y «Proteger los datos sin conexión», e instrucciones si el navegador no ofrece instalar.
- `public/_headers`: cabeceras de seguridad y caché para Cloudflare Pages o Netlify (el service worker y el manifest nunca se cachean).
- Guía `docs/instalar.md` para Android y Windows.
- Ya existían: service worker con precaché de todas las pantallas, aviso de actualización, cámara trasera en Android, botones de 48 px y lienzos sin gestos del navegador.

## Criterios de aceptación

| Criterio | Resultado |
| --- | --- |
| Manifest instalable con iconos y accesos directos | Cumplido (E2E) |
| Instalar desde la app cuando el navegador lo permite | Cumplido (E2E con aviso simulado) |
| Abre sin conexión tras la primera visita, con los datos | Cumplido (E2E: recarga sin red en Android y Windows) |
| Datos sin conexión protegidos | Cumplido (persistencia solicitada; prueba unitaria) |
| Instalación real en un móvil Android | Pendiente: requiere publicar la app (decisión de Oscar) |

## Pruebas

- Unitarias: almacenamiento y formato (3). Total: 160.
- E2E: manifest, accesos directos, instalación, arranque sin conexión. Total: 66 (2 omitidas, que necesitan Supabase real).

## Limitaciones

- Capacitor (app Android nativa) no se añade: la PWA cubre cámara, archivos y sin conexión; se valorará si hace falta algo que el navegador no ofrezca.
- No se reciben fotos compartidas desde la galería (Web Share Target); queda como mejora.
- iPhone/iPad no es objetivo del MVP; Safari instala desde «Compartir → Añadir a pantalla de inicio» sin aviso propio.

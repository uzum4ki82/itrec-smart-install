# Publicar ITREC Smart Install (Cloudflare Pages)

Decisión de Oscar (2026-12-09): alojamiento en Cloudflare Pages, plan gratuito (admite uso comercial). Cada push a `main` publica una versión nueva.

**Estado (2026-12-09):** publicada en https://itrec-smart-install.pages.dev (proyecto Pages `itrec-smart-install`, primera compilación correcta). Supabase Auth: Site URL = esa dirección; Redirect URLs = `https://itrec-smart-install.pages.dev/**` y `http://localhost:5173/**`.

## Primera vez (Oscar)
1. Crear cuenta en https://dash.cloudflare.com (gratis).
2. **Workers y Pages → Crear → Pages → Importar un repositorio de Git** y conectar GitHub, dando acceso al repositorio privado `uzum4ki82/itrec-smart-install`.
3. Configuración de compilación:
   - Rama de producción: `main`
   - Preajuste: ninguno (o «React (Vite)»)
   - Comando: `npm run build`
   - Directorio de salida: `dist`
4. Variables de entorno (Producción y Vista previa):
   - `NODE_VERSION` = `22`
   - `VITE_SUPABASE_URL` = `https://fvfzauggnipvkvjcejsm.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = clave publicable de Supabase (`sb_publishable_…`; es pública por diseño, la protección está en RLS)
5. Guardar e implementar. La app queda en `https://<nombre-del-proyecto>.pages.dev`.

## Después (Supabase → Authentication → URL Configuration)
- Site URL: `https://<nombre-del-proyecto>.pages.dev`
- Redirect URLs: añadir `https://<nombre-del-proyecto>.pages.dev/**` (necesario para «Restablecer contraseña»).

## Notas
- Las rutas de la app funcionan al recargar: Cloudflare Pages sirve `index.html` si no hay `404.html`.
- `public/_headers` fija cabeceras de seguridad y evita cachear el service worker.
- Nunca poner en Cloudflare claves secretas (la de IA va solo en Supabase → Edge Functions → Secrets).

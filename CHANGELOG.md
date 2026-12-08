# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versionado semántico.

## [Sin publicar]

### Cambiado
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

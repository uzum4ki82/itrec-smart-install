# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versionado semántico.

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

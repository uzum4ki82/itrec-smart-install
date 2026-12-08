# ITREC Smart Install

PWA profesional de ITREC para replanteo, mediciones y presupuestos de instalaciones eléctricas de baja tensión a partir de fotografías de paredes.

> La IA propone. El motor geométrico calcula. El instalador valida.

**Estado:** MVP completo: FASES 1 a 12 completadas (base técnica y seguridad; identidad y acceso; clientes, proyectos, habitaciones y paredes sin conexión; fotografías y calibración; motor geométrico y editor; IA intercambiable, pendiente de activar proveedor; optimización de recorridos; mediciones; catálogo y presupuestos; documentos PDF; PWA instalable en Android y Windows, pendiente de publicar; pruebas y optimización). Pendiente: publicar la app y probarla en obra. Instalación: [`docs/instalar.md`](docs/instalar.md). Consulta [`CHANGELOG.md`](CHANGELOG.md) y [`docs/pendientes.md`](docs/pendientes.md).

## Requisitos

- Node.js 22 o superior y npm.
- PostgreSQL 16+ instalado localmente (solo para `npm run test:rls` y `npm run gen:types`; no necesita estar arrancado).
- Un proyecto Supabase (el de ITREC ya existe: `itrec-smart-install`, región eu-west-3).

## Puesta en marcha

```bash
npm install
cp .env.example .env.local   # rellena VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY
npm run dev                  # http://localhost:5173
```

Para probar en un móvil Android hace falta HTTPS (la cámara solo funciona en HTTPS o `localhost`): usa un túnel o un despliegue de previsualización autorizado.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compila TypeScript y genera la PWA en `dist/` |
| `npm run typecheck` | Comprobación de tipos estricta |
| `npm run lint` | ESLint sin avisos permitidos |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run test:e2e` | Pruebas E2E en viewport Android (Pixel 7) y Windows (1366×768) |
| `npm run test:rls` | Aplica todas las migraciones en un PostgreSQL local desechable y prueba el aislamiento entre usuarios |
| `npm run gen:types` | Regenera `src/data/supabase/database.types.ts` desde las migraciones |
| `npm run check:secrets` | Falla si detecta claves secretas en el repositorio o en el build |
| `npm run check` | Todo lo anterior salvo E2E y RLS |

Si Playwright no puede descargar su navegador, usa uno instalado: `PW_CHROMIUM_PATH=/ruta/a/chrome npm run test:e2e`.

## Estructura

```
docs/          Decisiones (ADR), pendientes, errores
supabase/      Migraciones SQL, pruebas de RLS, Edge Functions (FASE 6)
scripts/       Utilidades: base local, tipos, detección de secretos
src/app/       Arranque, rutas, layout y registro de pantallas
src/domain/    Lógica pura (geometría, cálculo eléctrico, mediciones, presupuestos). Sin React ni red.
src/data/      Acceso a Supabase, almacenamiento local (Dexie) y sincronización
src/ai/        Cliente de análisis de fotografías
src/documents/ Plantillas PDF
src/features/  Pantallas por módulo
src/ui/        Componentes base con identidad ITREC
tests/e2e/     Pruebas Playwright
```

## Seguridad

- En el cliente solo se usa la clave **pública** de Supabase. La autorización la impone RLS.
- Cada fila lleva `owner_id`; las claves foráneas compuestas `(padre_id, owner_id)` impiden colgar datos de un proyecto ajeno.
- Los buckets de Storage son privados y la primera carpeta de cada ruta es el id del usuario.
- Nunca subas `.env.local` ni claves `service_role` o de IA.

## Aviso

Las propuestas, mediciones y presupuestos de esta aplicación no constituyen documentación eléctrica legalizada ni acreditan el cumplimiento del REBT.

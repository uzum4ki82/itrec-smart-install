# ADR 0002 · TypeScript 6.0.3 fijado

**Contexto.** La última versión publicada es TypeScript 7.0 (compilador nativo), pero `typescript-eslint` 8.x declara compatibilidad con `typescript >=4.8.4 <6.1.0` (comprobado en npm el 2026-12-08).

**Decisión.** Fijar `typescript@6.0.3` con `strict`, `noUncheckedIndexedAccess` y `exactOptionalPropertyTypes`. No se usa `baseUrl` (obsoleto en TS 6).

**Consecuencias.** Lint y compilador compatibles. Revisar la migración a TS 7 cuando `typescript-eslint` la soporte.

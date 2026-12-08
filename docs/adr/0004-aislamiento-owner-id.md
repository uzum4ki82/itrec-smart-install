# ADR 0004 · Aislamiento por owner_id con claves foráneas compuestas

**Contexto.** Ningún usuario puede acceder a proyectos de otro. Las políticas RLS basadas en subconsultas al padre son lentas y fáciles de olvidar.

**Decisión.** Todas las tablas de negocio llevan `owner_id` (por defecto `auth.uid()`), con `unique (id, owner_id)` en los padres. Los hijos referencian `(padre_id, owner_id)`. RLS: `owner_id = (select auth.uid())` en todas las tablas. `project_versions` y `ai_analyses` son inmutables (sin update ni delete). `documents` no admite update. Al aceptar un elemento o recorrido se registra `validated_by = auth.uid()`; sin usuario no se puede aceptar.

**Consecuencias.** La base de datos garantiza el aislamiento aunque la app tenga un fallo. Compartir proyectos entre empleados requerirá una tabla de organización y un ADR nuevo.

# Tareas pendientes

| Tema | Detalle | Responsable | Fase |
| --- | --- | --- | --- |
| Colores de marca | Confirmar `#183250` y `#148ACE` con el manual de marca de ITREC | Oscar | — |
| Registro público | Desactivar «Allow new users to sign up» en Supabase → Authentication → Sign In / Providers | Oscar | 2 |
| Cuentas | Invitar a los usuarios desde Supabase → Authentication → Users → Invite user | Oscar | 2 |
| URL de redirección | Añadir la URL final de la app y `http://localhost:5173/restablecer` en Supabase → Authentication → URL Configuration | Oscar | 2 |
| Prueba real de acceso | Ejecutar `E2E_REAL_SUPABASE=1 npm run test:e2e` desde un equipo con acceso a Supabase | Claude / Oscar | 2 |
| Migración 0004 | Aplicar en Supabase los índices compuestos (pendiente de confirmación) | Claude | 1 |
| Gestión de proyectos | Clientes, proyectos, habitaciones, paredes, versiones; Dexie y cola de sincronización | Claude | 3 |
| Tablas normativas | Verificar ITC-BT-19/21/25/26/27 contra el BOE consolidado; versionarlas | Claude | 5 |
| Clave de IA | Decidir proveedor, obtener clave y aprobar coste por análisis | Oscar | 6 |
| Integración continua | Valorar GitHub Actions (consume minutos del plan) | Oscar | — |
| Plan de Supabase | Valorar plan de pago y copias de seguridad antes del uso real | Oscar | antes del piloto |
| Tamaño del bundle | El JS principal supera 500 kB minificado (Supabase incluido): dividir por rutas con import() dinámico | Claude | 3 |
| TypeScript 7 | Migrar cuando typescript-eslint lo soporte | Claude | — |

# FASE 2 · Identidad ITREC y acceso

**Objetivo.** Dar a la aplicación la identidad de ITREC y un acceso real y seguro, base de todas las pantallas de negocio.

**Dependencias.** FASE 1 (proyecto Supabase, esquema y RLS). Logotipo oficial (recibido el 2026-12-08).

**Riesgos.** Colores aproximados hasta tener el manual de marca. Las URL de redirección del correo de recuperación deben configurarse en Supabase antes de usarse fuera de `localhost`.

## Criterios de aceptación

| Criterio | Resultado |
| --- | --- |
| Logotipo oficial en acceso, cabecera Android y menú lateral Windows | Cumplido (capturas revisadas) |
| Iconos PWA con el símbolo de ITREC, incluido icono `maskable` | Cumplido (E2E comprueba manifest e iconos) |
| Todos los pares de texto/fondo usados cumplen WCAG AA (≥ 4,5:1) | Cumplido (13 pares, prueba automática) |
| Sin sesión, cualquier ruta privada lleva a `/acceso` y vuelve a la ruta pedida tras entrar | Cumplido (E2E) |
| Errores de formulario junto al campo, sin llamar al servidor | Cumplido (E2E) |
| Mensajes claros para credenciales incorrectas y falta de red | Cumplido (E2E simulado; en este entorno la red a Supabase está bloqueada y la app muestra «No hay conexión») |
| Restablecer contraseña: solicitud con mensaje neutro y enlace inválido bloqueado | Cumplido (E2E) |
| Cerrar sesión desde Ajustes y no poder volver sin entrar | Cumplido (E2E) |
| `?volver=` no permite redirigir a otro dominio | Cumplido (E2E) |
| Inicio de sesión real con una cuenta de ITREC | **Pendiente**: requiere crear la cuenta por invitación en Supabase |

## Pruebas

- `npm test`: 31 pruebas unitarias.
- `npm run test:e2e`: 26 pruebas en Android (Pixel 7) y Windows (1366×768); 2 omitidas (servidor real, se activan con `E2E_REAL_SUPABASE=1`).
- `npm run test:rls`: sin cambios de esquema en esta fase; superadas.

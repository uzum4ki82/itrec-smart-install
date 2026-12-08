# ADR 0010 · Detalle de la sincronización offline (FASE 3)

**Contexto.** El ADR 0008 fija el enfoque offline-first. En la FASE 3 hay que concretar cómo se envían, reciben y concilian los cambios.

**Decisión.**
- **Base local por usuario** (`itrec-smart-install-<id>`): en un dispositivo compartido no se mezclan cuentas.
- **Identificadores generados en el dispositivo** (`crypto.randomUUID`): se pueden crear proyectos, habitaciones y paredes sin red.
- **Bandeja de salida ordenada** (`outbox`): se envía en orden de creación, así los padres llegan antes que los hijos. Las ediciones de una fila pendiente se fusionan en una sola entrada. Borrar algo que nunca llegó al servidor no envía nada.
- **Concurrencia optimista**: `update` y `delete` llevan `version=eq.N`. Si el servidor tiene otra versión, el cambio no se aplica: queda registrado como **conflicto** y se muestra en Inicio con dos opciones («Aplicar mis cambios» o «Mantener la del servidor»). Nunca se sobrescribe en silencio.
- **Errores**: sin red o error 5xx → se reintenta más tarde; rechazo definitivo (RLS, restricción) → la entrada queda «rechazada», no bloquea el resto y el usuario puede descartarla.
- **Código de proyecto** `AAAA-NNN` generado en el dispositivo; si choca con otro dispositivo, la sincronización asigna el siguiente libre.
- **Descarga**: tras enviar, se descarga el estado completo de las tablas del usuario (paginado de 1000 en 1000). Las filas con cambios pendientes se respetan; las que ya no existen en el servidor se borran del dispositivo.
- **Versiones de proyecto**: exigen conexión. Se sincroniza antes, la instantánea se construye con datos ya confirmados por el servidor y el número de versión no se repite entre dispositivos.
- **Disparadores**: al arrancar, tras cada cambio (agrupados 0,8 s), al recuperar la red y cada 60 s.

**Alternativas descartadas.** Descarga incremental por `updated_at` con lápidas de borrado: más eficiente, pero necesita una tabla de borrados en el servidor. Con el volumen de la FASE 3 (decenas de proyectos) la descarga completa es más simple y robusta. Se revisará cuando entren fotografías (FASE 4).

**Consecuencias.** Las pantallas leen siempre de la base local (consultas reactivas de Dexie) y nunca esperan a la red. 11 pruebas unitarias cubren la cola (fusión, cascadas, reconexión, conflictos, renumeración, rechazos) contra un servidor en memoria con el mismo contrato que Supabase.

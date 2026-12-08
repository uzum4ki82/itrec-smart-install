# FASE 6 · Inteligencia artificial intercambiable

**Objetivo.** Que una IA analice la foto calibrada de una pared y proponga elementos (lo que ve y dónde pondría mecanismos nuevos), sin que nada de lo que diga se convierta en medida o en diseño sin la validación del instalador.

**Dependencias.** FASE 4 (fotos calibradas en Storage) y FASE 5 (elementos con `origin` y `status`). Tabla `ai_analyses` de la FASE 1. ADR 0007.

**Riesgos.**
- Coste por análisis. Mitigación: límite diario por usuario (`AI_DAILY_LIMIT`, 20 por defecto), solo fotos calibradas y una imagen de trabajo de 2048 px como máximo.
- Respuestas inventadas o con formato incorrecto. Mitigación: contrato Zod estricto (sin campos de medida, coordenadas 0–1), validación en el servidor y otra vez en el cliente, y registro inmutable de cada respuesta en `ai_analyses`.
- Afirmaciones sobre lo que hay dentro de la pared o sobre el REBT. Mitigación: el prompt lo prohíbe, y las sospechas van a «limitations».
- Dependencia de un proveedor. Mitigación: interfaz `VisionProvider`; cambiar de proveedor es añadir un archivo.

## Qué se ha hecho

- **Contrato** `supabase/functions/_shared/photoAnalysis.ts` (compartido por la función y la app): elementos vistos (con certeza `visible` / `partly_visible` / `inferred` y confianza), ubicaciones propuestas, datos que faltan y limitaciones. La IA solo da puntos de la imagen; **no hay ningún campo de medida**. Prompt versionado (`photo-analysis-1`).
- **Edge Function `analyze-photo`**: comprueba la sesión, aplica el límite diario, exige foto calibrada, descarga la copia de trabajo con los permisos del usuario (RLS; nunca `service_role`), llama al proveedor, valida y registra en `ai_analyses`. Sin proveedor configurado responde «IA no activada» (503).
- **Adaptador de Claude (Anthropic)** con salida estructurada validada por Zod. **No está activado**: requiere `AI_PROVIDER=anthropic` y `ANTHROPIC_API_KEY` como secretos en Supabase; el modelo se elige con `AI_MODEL`.
- **Motor geométrico**: `src/domain/ai/proposals.ts` lleva cada punto a la pared (u, v en mm) con la inversa de la homografía y descarta los que caen fuera de la pared calibrada.
- **Editor, vista Foto**: botón «Analizar foto con IA». Las propuestas entran como `status = proposed` con `origin` `ai_detected`, `ai_estimated` o `unknown`, su confianza y su análisis de origen. Se dibujan en morado con «?», no cuentan en el resumen ni en mediciones, y se aceptan o rechazan una a una o todas juntas (con deshacer). Al aceptar quedan firmadas por el instalador; lo rechazado no se dibuja pero se conserva.

## Criterios de aceptación

| Criterio | Resultado |
| --- | --- |
| Proveedor intercambiable sin tocar el resto | Cumplido (interfaz `VisionProvider`) |
| Ninguna clave en el navegador | Cumplido (solo la Edge Function la leería, como secreto) |
| Respuesta JSON validada con esquema; lo no válido no se usa y queda registrado | Cumplido (unitarias y E2E) |
| La IA no da medidas; las posiciones las calcula la geometría | Cumplido (el esquema rechaza campos de medida) |
| Distinguir detectado, estimado, desconocido y confirmado | Cumplido (`origin` + `status`) |
| Datos que faltan y limitaciones visibles | Cumplido |
| Todo editable y reversible; nada cuenta sin aceptar | Cumplido (E2E con deshacer) |
| Análisis real con un proveedor | **Pendiente** de que Oscar elija proveedor y apruebe el coste |

## Pruebas

- `npm test`: 108 unitarias (4 nuevas: contrato, prompt y paso de imagen a pared).
- E2E: 1 nueva (en Android y Windows) con la función simulada: aviso de IA no activada, propuestas, aceptar todas, deshacer, rehacer y filas sincronizadas con su origen.
- La Edge Function no se ha desplegado ni ejecutado: no hay proveedor contratado y este entorno no tiene Deno.

## Para activarla (cuando Oscar lo decida)

1. Elegir proveedor y modelo, y aprobar el coste por análisis.
2. Desplegar la función `analyze-photo` en el proyecto de Supabase.
3. Guardar los secretos `AI_PROVIDER`, la clave del proveedor y, si se quiere, `AI_MODEL` y `AI_DAILY_LIMIT`.

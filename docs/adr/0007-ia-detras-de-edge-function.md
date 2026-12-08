# ADR 0007 · IA detrás de una Edge Function y estados de origen

**Contexto.** Las claves de IA no pueden estar en el cliente y la IA no puede producir medidas definitivas.

**Decisión.** Una Edge Function `analyze-photo` llamará al proveedor mediante una interfaz `VisionProvider` intercambiable y validará la respuesta con Zod. Cada respuesta se registra en `ai_analyses`. Todo lo propuesto entra como `status = 'proposed'` con `origin` `ai_detected` / `ai_estimated` / `unknown`. Solo `accepted` cuenta en mediciones.

**Consecuencias.** El proveedor se cambia sin tocar el resto. Requiere una clave de API y aceptar su coste antes de la FASE 6.

**Actualización FASE 6.** Implementado en `supabase/functions/analyze-photo` con el contrato `supabase/functions/_shared/photoAnalysis.ts`. La IA devuelve solo puntos de la imagen (0–1); la posición en la pared la calcula la homografía. El rechazo de un análisis por formato queda registrado como `valid = false`. Límite diario por usuario configurable. Proveedor no activado hasta la aprobación de ITREC.

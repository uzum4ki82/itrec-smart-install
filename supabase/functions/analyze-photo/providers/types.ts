import type { AnalysisContext } from '../../_shared/photoAnalysis.ts';

/** Proveedor de visión intercambiable (ADR 0007). Cambiar de proveedor = añadir un archivo aquí. */
export interface VisionProvider {
  readonly name: string;
  readonly model: string;
  analyze(input: { imageBase64: string; mediaType: 'image/jpeg' | 'image/png' | 'image/webp'; context: AnalysisContext }): Promise<VisionResult>;
}

export interface VisionResult {
  /** Respuesta tal cual (se guarda para auditoría). */
  readonly raw: unknown;
  /** Objeto que el proveedor dice que cumple el formato; se vuelve a validar con Zod. */
  readonly candidate: unknown;
  /** Motivo si el proveedor no devolvió nada utilizable (rechazo, límite de tokens…). */
  readonly failure: string | null;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
}

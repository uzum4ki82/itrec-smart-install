import { z } from 'zod';

/**
 * Contrato entre la IA y la aplicación (lo usan la Edge Function y el cliente).
 * La IA solo señala posiciones en la imagen (0–1) y cómo de segura está: nunca da medidas.
 * Las posiciones reales en la pared las calcula el motor geométrico con la calibración.
 */
export const PROMPT_VERSION = 'photo-analysis-1';

export const DETECTABLE_TYPES = [
  'socket',
  'switch',
  'light_point',
  'junction_box',
  'mechanism_box',
  'panel',
  'door',
  'window',
  'existing_mechanism',
  'obstacle',
] as const;

export const SUGGESTABLE_TYPES = ['socket', 'switch', 'light_point', 'junction_box'] as const;

const imagePoint = {
  /** Horizontal, 0 = borde izquierdo de la imagen, 1 = borde derecho. */
  x: z.number().min(0).max(1),
  /** Vertical, 0 = borde superior, 1 = borde inferior. */
  y: z.number().min(0).max(1),
};

export const PhotoAnalysisSchema = z
  .object({
    /** Lo que se ve en la foto. */
    items: z
      .array(
        z
          .object({
            type: z.enum(DETECTABLE_TYPES),
            ...imagePoint,
            /** visible: se ve claramente; partly_visible: se ve en parte; inferred: no se ve, se deduce. */
            certainty: z.enum(['visible', 'partly_visible', 'inferred']),
            confidence: z.number().min(0).max(1),
            note: z.string().max(200),
          })
          .strict(),
      )
      .max(60),
    /** Ubicaciones propuestas para mecanismos nuevos. */
    suggestions: z
      .array(
        z
          .object({
            type: z.enum(SUGGESTABLE_TYPES),
            ...imagePoint,
            confidence: z.number().min(0).max(1),
            reason: z.string().max(200),
          })
          .strict(),
      )
      .max(30),
    /** Datos que faltan y que el instalador debería aportar. */
    questions: z.array(z.string().max(300)).max(10),
    /** Lo que la foto no permite saber (por ejemplo, el interior de la pared). */
    limitations: z.array(z.string().max(300)).max(10),
  })
  .strict();

export type PhotoAnalysis = z.infer<typeof PhotoAnalysisSchema>;

export type ParseResult = { readonly ok: true; readonly value: PhotoAnalysis } | { readonly ok: false; readonly errors: string[] };

/** Valida una respuesta (ya convertida a objeto). Nada sin validar llega a la aplicación. */
export function parsePhotoAnalysis(data: unknown): ParseResult {
  const r = PhotoAnalysisSchema.safeParse(data);
  if (r.success) return { ok: true, value: r.data };
  return { ok: false, errors: r.error.issues.map((i) => `${i.path.join('.') || '(raíz)'}: ${i.message}`) };
}

export interface AnalysisContext {
  readonly wallLabel: string;
  readonly wallLengthMm: number | null;
  readonly wallHeightMm: number | null;
  readonly roomType: string;
}

/** Instrucciones para el modelo. Se versionan con PROMPT_VERSION. */
export function buildPrompt(ctx: AnalysisContext): string {
  const size = ctx.wallLengthMm && ctx.wallHeightMm ? `La pared mide ${ctx.wallLengthMm} mm de largo y ${ctx.wallHeightMm} mm de alto (dato medido por el instalador).` : 'Las medidas de la pared no se conocen.';
  return [
    `Eres un técnico de instalaciones eléctricas de baja tensión en España. Analiza la foto de la pared ${ctx.wallLabel} de una estancia de tipo "${ctx.roomType}". ${size}`,
    'Devuelve solo lo que pide el formato:',
    '- items: elementos que se ven (enchufes, interruptores, puntos de luz, cajas, cuadro, puertas, ventanas, mecanismos existentes, obstáculos). Para cada uno, su centro en coordenadas de la imagen entre 0 y 1 (x desde la izquierda, y desde arriba), la certeza y una confianza entre 0 y 1.',
    '- suggestions: ubicaciones razonables para mecanismos nuevos, con el motivo. Son propuestas que el instalador revisará.',
    '- questions: datos que faltan para diseñar la instalación.',
    '- limitations: lo que la foto no permite saber.',
    'Reglas: no des medidas ni distancias en ninguna unidad. No afirmes que existe nada dentro de la pared: tuberías, cables o elementos estructurales ocultos no se ven en una foto; si sospechas algo, dilo en limitations. No afirmes que algo cumple el REBT. Si no estás seguro de un elemento, usa certainty "inferred" y una confianza baja.',
  ].join('\n');
}

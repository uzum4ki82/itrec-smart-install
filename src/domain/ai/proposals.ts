import { applyHomography, type Mat3 } from '@/domain/geometry/homography';
import type { PhotoAnalysis } from '../../../supabase/functions/_shared/photoAnalysis';

/**
 * De la respuesta de la IA a propuestas sobre la pared. La IA solo marca puntos en la imagen;
 * el motor geométrico los lleva a la pared con la inversa de la homografía de calibración.
 * Todo nace como propuesta (status = proposed): no cuenta hasta que el instalador la acepta.
 */
export type ProposalOrigin = 'ai_detected' | 'ai_estimated' | 'unknown';

export interface Proposal {
  readonly type: PhotoAnalysis['items'][number]['type'];
  readonly u: number;
  readonly v: number;
  readonly origin: ProposalOrigin;
  readonly confidence: number;
  readonly note: string;
}

export interface ProposalSet {
  readonly proposals: readonly Proposal[];
  /** Puntos que caen fuera de la pared calibrada (no se pueden situar). */
  readonly outside: number;
  readonly questions: readonly string[];
  readonly limitations: readonly string[];
}

/** Margen para aceptar un punto justo en el borde de la pared. */
export const WALL_MARGIN_MM = 50;

export function proposalsFromAnalysis(
  analysis: PhotoAnalysis,
  photo: { readonly width_px: number; readonly height_px: number; readonly inverse: Mat3 },
  wall: { readonly length: number; readonly height: number },
): ProposalSet {
  let outside = 0;
  const proposals: Proposal[] = [];
  const place = (x: number, y: number) => {
    const p = applyHomography(photo.inverse, { x: x * photo.width_px, y: y * photo.height_px });
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    if (p.x < -WALL_MARGIN_MM || p.x > wall.length + WALL_MARGIN_MM || p.y < -WALL_MARGIN_MM || p.y > wall.height + WALL_MARGIN_MM) return null;
    return { u: Math.round(Math.min(wall.length, Math.max(0, p.x))), v: Math.round(Math.min(wall.height, Math.max(0, p.y))) };
  };
  for (const item of analysis.items) {
    const at = place(item.x, item.y);
    if (!at) {
      outside++;
      continue;
    }
    const origin: ProposalOrigin = item.certainty === 'inferred' ? (item.type === 'obstacle' ? 'unknown' : 'ai_estimated') : 'ai_detected';
    proposals.push({ type: item.type, ...at, origin, confidence: item.confidence, note: item.note });
  }
  for (const s of analysis.suggestions) {
    const at = place(s.x, s.y);
    if (!at) {
      outside++;
      continue;
    }
    proposals.push({ type: s.type, ...at, origin: 'ai_estimated', confidence: s.confidence, note: `Propuesta: ${s.reason}` });
  }
  return { proposals, outside, questions: analysis.questions, limitations: analysis.limitations };
}

import { applyHomography, computeHomography, distance, invert, isConvexQuad, type Mat3, type Point } from '@/domain/geometry/homography';

/**
 * Calibración de una foto de pared.
 * El usuario marca en la foto las 4 esquinas de un rectángulo de la pared cuyas medidas
 * reales conoce (la pared entera o una referencia como una puerta), y una distancia de
 * control medida con cinta o láser. El error de control decide la calidad.
 *
 * Coordenadas de pared: u en mm hacia la derecha desde el borde izquierdo, v en mm hacia
 * arriba desde el suelo. Coordenadas de imagen: px de la foto ya orientada.
 */

/** Objetivo del producto: error máximo de 2 cm en paredes planas. */
export const GOOD_ERROR_MM = 20;
export const REVIEW_ERROR_MM = 50;
/** Una distancia de control demasiado corta no permite estimar el error con fiabilidad. */
export const MIN_CONTROL_MM = 500;

export type CalibrationQuality = 'good' | 'review' | 'invalid';

export interface ReferenceRect {
  readonly widthMm: number;
  readonly heightMm: number;
  /** Posición de la esquina inferior izquierda del rectángulo en la pared (0,0 si es la pared entera). */
  readonly originU?: number;
  readonly originV?: number;
}

export interface CalibrationInput {
  readonly reference: ReferenceRect;
  /** Esquinas en la imagen, en orden: superior izquierda, superior derecha, inferior derecha, inferior izquierda. */
  readonly corners: readonly [Point, Point, Point, Point];
  readonly control: { readonly imagePoints: readonly [Point, Point]; readonly measuredMm: number };
}

export type CalibrationResult =
  | {
      readonly ok: true;
      /** Pared (mm) → imagen (px). */
      readonly homography: Mat3;
      readonly errorMm: number;
      readonly controlComputedMm: number;
      readonly quality: CalibrationQuality;
    }
  | { readonly ok: false; readonly message: string };

export function referenceCornersOnWall(ref: ReferenceRect): [Point, Point, Point, Point] {
  const u = ref.originU ?? 0;
  const v = ref.originV ?? 0;
  return [
    { x: u, y: v + ref.heightMm },
    { x: u + ref.widthMm, y: v + ref.heightMm },
    { x: u + ref.widthMm, y: v },
    { x: u, y: v },
  ];
}

export function qualityFor(errorMm: number): CalibrationQuality {
  if (errorMm <= GOOD_ERROR_MM) return 'good';
  if (errorMm <= REVIEW_ERROR_MM) return 'review';
  return 'invalid';
}

export function calibrate(input: CalibrationInput): CalibrationResult {
  const { reference, corners, control } = input;
  if (!(reference.widthMm > 0 && reference.heightMm > 0)) {
    return { ok: false, message: 'Faltan las medidas reales del rectángulo de referencia.' };
  }
  if (!isConvexQuad(corners)) {
    return { ok: false, message: 'Las cuatro esquinas no forman un cuadrilátero válido. Márcalas en orden: arriba izquierda, arriba derecha, abajo derecha, abajo izquierda.' };
  }
  if (!(control.measuredMm >= MIN_CONTROL_MM)) {
    return { ok: false, message: `La distancia de control debe medir al menos ${MIN_CONTROL_MM / 10} cm para comprobar la precisión.` };
  }
  if (distance(control.imagePoints[0], control.imagePoints[1]) < 5) {
    return { ok: false, message: 'Los dos puntos de control están demasiado juntos en la foto.' };
  }
  const homography = computeHomography(referenceCornersOnWall(reference), corners);
  const inverse = homography ? invert(homography) : null;
  if (!homography || !inverse) return { ok: false, message: 'No se pudo calcular la perspectiva con esos puntos.' };

  const controlComputedMm = measureOnWall(inverse, control.imagePoints[0], control.imagePoints[1]);
  const errorMm = Math.abs(controlComputedMm - control.measuredMm);
  return { ok: true, homography, errorMm: round1(errorMm), controlComputedMm: round1(controlComputedMm), quality: qualityFor(errorMm) };
}

/** Punto de la imagen → coordenadas de pared (mm). Necesita la inversa de la homografía. */
export function imageToWall(inverse: Mat3, p: Point): Point {
  return applyHomography(inverse, p);
}

/** Distancia real entre dos puntos marcados en la foto, sobre el plano de la pared. */
export function measureOnWall(inverse: Mat3, a: Point, b: Point): number {
  return distance(imageToWall(inverse, a), imageToWall(inverse, b));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

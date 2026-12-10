/**
 * Medición con la cámara mediante realidad aumentada (WebXR + ARCore).
 *
 * Lógica pura, sin APIs del navegador: geometría 3D de los puntos que devuelve el hit-test,
 * estabilización, proyección a pantalla y validación de la medida. El motor de AR (ARCore)
 * estima la posición de la superficie; aquí solo se calcula de forma determinista sobre esos
 * puntos. La medida resultante es una PROPUESTA: el instalador la revisa antes de usarla.
 *
 * Unidades: WebXR trabaja en metros; este módulo devuelve milímetros.
 */

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Cuaternión de orientación (x, y, z, w) como lo da XRRigidTransform.orientation. */
export interface Quat {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
}

/** Por debajo de 10 cm el ruido del seguimiento pesa demasiado frente a la medida. */
export const AR_MIN_MM = 100;
/** Más allá de 8 m la precisión de ARCore cae mucho; mejor cinta o láser. */
export const AR_MAX_MM = 8000;
/** Distancia de la cámara a la superficie a partir de la cual se avisa de baja precisión. */
export const AR_FAR_CAMERA_MM = 3000;
/** Una superficie es «vertical» (pared) si su normal se aparta menos de 20° de la horizontal. */
export const VERTICAL_TOLERANCE_DEG = 20;
/** Muestras de hit-test que se promedian al fijar un punto. */
export const STABLE_SAMPLES = 15;
/** Dispersión máxima admitida entre las muestras de un punto fijado. */
export const MAX_SPREAD_MM = 15;

export function distance3(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/** Distancia en milímetros entre dos puntos en metros, redondeada a 1 mm. */
export function distanceMm(a: Vec3, b: Vec3): number {
  return Math.round(distance3(a, b) * 1000);
}

/** Rota un vector por un cuaternión unitario. */
export function rotate(q: Quat, v: Vec3): Vec3 {
  // v' = v + 2w(q×v) + 2 q×(q×v)
  const cx = q.y * v.z - q.z * v.y;
  const cy = q.z * v.x - q.x * v.z;
  const cz = q.x * v.y - q.y * v.x;
  const ccx = q.y * cz - q.z * cy;
  const ccy = q.z * cx - q.x * cz;
  const ccz = q.x * cy - q.y * cx;
  return { x: v.x + 2 * (q.w * cx + ccx), y: v.y + 2 * (q.w * cy + ccy), z: v.z + 2 * (q.w * cz + ccz) };
}

/**
 * En WebXR, el eje Y de la pose de un resultado de hit-test es la normal de la superficie.
 * Devuelve el tipo de superficie según esa normal (Y es «arriba» en el espacio local).
 */
export function surfaceKind(orientation: Quat): 'vertical' | 'horizontal' | 'inclined' {
  const n = rotate(orientation, { x: 0, y: 1, z: 0 });
  const len = Math.hypot(n.x, n.y, n.z) || 1;
  const angleFromHorizontalDeg = (Math.asin(Math.min(1, Math.abs(n.y) / len)) * 180) / Math.PI;
  if (angleFromHorizontalDeg <= VERTICAL_TOLERANCE_DEG) return 'vertical';
  if (angleFromHorizontalDeg >= 90 - VERTICAL_TOLERANCE_DEG) return 'horizontal';
  return 'inclined';
}

export function averagePoint(points: readonly Vec3[]): Vec3 | null {
  if (points.length === 0) return null;
  let x = 0;
  let y = 0;
  let z = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
    z += p.z;
  }
  return { x: x / points.length, y: y / points.length, z: z / points.length };
}

/** Máxima distancia (mm) de una muestra a la media: mide cuánto «baila» el punto. */
export function spreadMm(points: readonly Vec3[]): number {
  const mean = averagePoint(points);
  if (!mean) return 0;
  return Math.round(Math.max(...points.map((p) => distance3(p, mean))) * 1000);
}

/**
 * Proyecta un punto del espacio de referencia a píxeles CSS de la pantalla.
 * `viewMatrix` es la inversa de la pose de la vista (view.transform.inverse.matrix),
 * `projection` la matriz de proyección de la vista; ambas en orden de columnas (WebGL).
 */
export function projectToScreen(
  p: Vec3,
  viewMatrix: ArrayLike<number>,
  projection: ArrayLike<number>,
  viewport: { readonly width: number; readonly height: number },
): { x: number; y: number; visible: boolean } {
  const v = mulPoint(viewMatrix, p);
  const c = mulPoint(projection, v);
  if (c.w <= 0) return { x: 0, y: 0, visible: false };
  const ndcX = c.x / c.w;
  const ndcY = c.y / c.w;
  const x = ((ndcX + 1) / 2) * viewport.width;
  const y = ((1 - ndcY) / 2) * viewport.height;
  const visible = ndcX >= -1 && ndcX <= 1 && ndcY >= -1 && ndcY <= 1;
  return { x, y, visible };
}

function mulPoint(m: ArrayLike<number>, p: { x: number; y: number; z: number; w?: number }) {
  const w = p.w ?? 1;
  const at = (i: number) => m[i] ?? 0;
  return {
    x: at(0) * p.x + at(4) * p.y + at(8) * p.z + at(12) * w,
    y: at(1) * p.x + at(5) * p.y + at(9) * p.z + at(13) * w,
    z: at(2) * p.x + at(6) * p.y + at(10) * p.z + at(14) * w,
    w: at(3) * p.x + at(7) * p.y + at(11) * p.z + at(15) * w,
  };
}

export interface ArPointInfo {
  readonly position: Vec3;
  readonly surface: 'vertical' | 'horizontal' | 'inclined';
  /** Distancia de la cámara al punto cuando se fijó, en mm. */
  readonly cameraDistanceMm: number;
  /** Dispersión de las muestras promediadas, en mm. */
  readonly spreadMm: number;
}

export type ArMeasurementCheck =
  | { readonly ok: true; readonly valueMm: number; readonly warnings: readonly string[] }
  | { readonly ok: false; readonly message: string };

/** Valida una medida AR antes de proponerla al instalador. No la da nunca por definitiva. */
export function checkArMeasurement(a: ArPointInfo, b: ArPointInfo): ArMeasurementCheck {
  const valueMm = distanceMm(a.position, b.position);
  if (valueMm < AR_MIN_MM) return { ok: false, message: `La distancia es demasiado corta para medirla con la cámara (mínimo ${AR_MIN_MM / 10} cm).` };
  if (valueMm > AR_MAX_MM) return { ok: false, message: `La distancia supera ${AR_MAX_MM / 1000} m: mídela con cinta o láser.` };
  const warnings: string[] = [];
  if (a.surface !== 'vertical' || b.surface !== 'vertical') warnings.push('Algún punto no está sobre una superficie vertical: comprueba que has apuntado a la pared.');
  if (Math.max(a.cameraDistanceMm, b.cameraDistanceMm) > AR_FAR_CAMERA_MM) warnings.push('Has medido a más de 3 m de la pared: acércate para ganar precisión.');
  if (Math.max(a.spreadMm, b.spreadMm) > MAX_SPREAD_MM) warnings.push('El punto se movía al fijarlo: mantén el móvil quieto y repite si la medida no cuadra.');
  return { ok: true, valueMm, warnings };
}

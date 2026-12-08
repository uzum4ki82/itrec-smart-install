/**
 * Homografía plana (transformación proyectiva 2D) por DLT normalizado (Hartley).
 * Convierte coordenadas reales de pared (mm) en coordenadas de imagen (px) y viceversa.
 */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Matriz 3×3 por filas: [h11, h12, h13, h21, h22, h23, h31, h32, h33]. */
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number];

export function applyHomography(h: Mat3, p: Point): Point {
  const w = h[6] * p.x + h[7] * p.y + h[8];
  return { x: (h[0] * p.x + h[1] * p.y + h[2]) / w, y: (h[3] * p.x + h[4] * p.y + h[5]) / w };
}

export function multiply(a: Mat3, b: Mat3): Mat3 {
  const r: number[] = [];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) r.push(a[i * 3]! * b[j]! + a[i * 3 + 1]! * b[3 + j]! + a[i * 3 + 2]! * b[6 + j]!);
  return r as unknown as Mat3;
}

export function invert(m: Mat3): Mat3 | null {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  const inv = [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d];
  return inv.map((v) => v / det) as unknown as Mat3;
}

/** Normaliza puntos: centroide en el origen y distancia media √2. Mejora la estabilidad numérica. */
function normalization(points: readonly Point[]): Mat3 {
  const n = points.length;
  const cx = points.reduce((s, p) => s + p.x, 0) / n;
  const cy = points.reduce((s, p) => s + p.y, 0) / n;
  const mean = points.reduce((s, p) => s + Math.hypot(p.x - cx, p.y - cy), 0) / n;
  const k = mean > 0 ? Math.SQRT2 / mean : 1;
  return [k, 0, -k * cx, 0, k, -k * cy, 0, 0, 1];
}

/** Resuelve A·x = b por eliminación gaussiana con pivoteo parcial. */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[pivot]![col]!)) pivot = r;
    if (Math.abs(m[pivot]![col]!) < 1e-12) return null;
    [m[col], m[pivot]] = [m[pivot]!, m[col]!];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = m[r]![col]! / m[col]![col]!;
      for (let c = col; c <= n; c++) m[r]![c]! -= factor * m[col]![c]!;
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}

/**
 * Calcula H tal que dst ≈ H·src. Con 4 puntos es exacta; con más, mínimos cuadrados.
 * Devuelve null si los puntos están degenerados (tres alineados, repetidos…).
 */
export function computeHomography(src: readonly Point[], dst: readonly Point[]): Mat3 | null {
  if (src.length !== dst.length || src.length < 4) return null;
  const ts = normalization(src);
  const td = normalization(dst);
  const s = src.map((p) => applyHomography(ts, p));
  const d = dst.map((p) => applyHomography(td, p));

  // Sistema con h33 = 1: dos ecuaciones por punto.
  const rows: number[][] = [];
  const rhs: number[] = [];
  s.forEach((p, i) => {
    const q = d[i]!;
    rows.push([p.x, p.y, 1, 0, 0, 0, -q.x * p.x, -q.x * p.y]);
    rhs.push(q.x);
    rows.push([0, 0, 0, p.x, p.y, 1, -q.y * p.x, -q.y * p.y]);
    rhs.push(q.y);
  });
  // Ecuaciones normales (para 4 puntos equivale a la solución exacta).
  const ata = Array.from({ length: 8 }, (_, i) => Array.from({ length: 8 }, (_, j) => rows.reduce((acc, r) => acc + r[i]! * r[j]!, 0)));
  const atb = Array.from({ length: 8 }, (_, i) => rows.reduce((acc, r, k) => acc + r[i]! * rhs[k]!, 0));
  const h = solve(ata, atb);
  if (!h || h.some((v) => !Number.isFinite(v))) return null;
  const hn: Mat3 = [h[0]!, h[1]!, h[2]!, h[3]!, h[4]!, h[5]!, h[6]!, h[7]!, 1];
  const tdInv = invert(td);
  if (!tdInv) return null;
  const full = multiply(tdInv, multiply(hn, ts));
  const scale = full[8];
  if (Math.abs(scale) < 1e-15) return null;
  return full.map((v) => v / scale) as unknown as Mat3;
}

/** Error de reproyección medio (en unidades de dst). */
export function reprojectionError(h: Mat3, src: readonly Point[], dst: readonly Point[]): number {
  return src.reduce((acc, p, i) => {
    const q = applyHomography(h, p);
    return acc + Math.hypot(q.x - dst[i]!.x, q.y - dst[i]!.y);
  }, 0) / src.length;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** true si el cuadrilátero (en orden) es convexo y no degenerado. */
export function isConvexQuad(q: readonly Point[]): boolean {
  if (q.length !== 4) return false;
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i]!;
    const b = q[(i + 1) % 4]!;
    const c = q[(i + 2) % 4]!;
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-9) return false;
    const s = Math.sign(cross);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

import type { Point } from '@/domain/geometry/homography';
import type { RoomLayout, WallGeometry } from './roomLayout';
import { wallPointInPlan } from './roomLayout';
import type { PathPoint } from './routePath';

/**
 * Proyecciones del modelo (coordenadas de pared u,v y de planta x,y, en mm) a las vistas
 * del editor. Las vistas solo dibujan: la fuente de verdad sigue siendo el modelo.
 */
export interface Frame {
  readonly width: number;
  readonly height: number;
  toCanvas(p: Point): Point;
  fromCanvas(p: Point): Point;
}

export const DEFAULT_MARGIN_MM = 300;

/** Alzados desarrollados: x = s (recorrido por el perímetro), y = altura hacia arriba. */
export function elevationFrame(layout: RoomLayout, margin = DEFAULT_MARGIN_MM): Frame {
  const maxH = Math.max(0, ...layout.walls.map((w) => w.height)) || 2500;
  return {
    width: Math.max(layout.perimeter, 1000) + margin * 2,
    height: maxH + margin * 2,
    toCanvas: (p) => ({ x: p.x + margin, y: margin + maxH - p.y }),
    fromCanvas: (p) => ({ x: p.x - margin, y: maxH - (p.y - margin) }),
  };
}

/** Planta: x, y tal cual (y hacia abajo en pantalla), desplazados para que todo quede dentro. */
export function planFrame(layout: RoomLayout, margin = DEFAULT_MARGIN_MM): Frame {
  const { minX, minY, maxX, maxY } = layout.bounds;
  return {
    width: Math.max(maxX - minX, 1000) + margin * 2,
    height: Math.max(maxY - minY, 1000) + margin * 2,
    toCanvas: (p) => ({ x: p.x - minX + margin, y: p.y - minY + margin }),
    fromCanvas: (p) => ({ x: p.x + minX - margin, y: p.y + minY - margin }),
  };
}

type WallPoint = Extract<PathPoint, { surface: 'wall' }>;

function wallOf(layout: RoomLayout, id: string): WallGeometry | undefined {
  return layout.walls.find((w) => w.id === id);
}

/** Punto de pared en el desarrollo (s, v). */
export function developedPoint(layout: RoomLayout, p: WallPoint): Point | null {
  const wall = wallOf(layout, p.wall_id);
  return wall ? { x: wall.offset + p.u, y: p.v } : null;
}

/** Cualquier punto del recorrido en planta (los de pared, sobre la línea de la pared). */
export function planPoint(layout: RoomLayout, p: PathPoint): Point | null {
  if (p.surface !== 'wall') return { x: p.x, y: p.y };
  const wall = wallOf(layout, p.wall_id);
  return wall ? wallPointInPlan(wall, p.u) : null;
}

/**
 * Tramos de un recorrido visibles en alzados. Solo los tramos pared–pared; si el camino
 * más corto cruza el cierre del perímetro, el tramo se parte en los dos extremos.
 */
export function elevationRuns(layout: RoomLayout, path: readonly PathPoint[]): Point[][] {
  const runs: Point[][] = [];
  let current: Point[] = [];
  const closed = layout.closureErrorMm < 1 && layout.perimeter > 0;
  const flush = () => {
    if (current.length >= 2) runs.push(current);
    current = [];
  };
  for (const p of path) {
    const d = p.surface === 'wall' ? developedPoint(layout, p) : null;
    if (!d) {
      flush();
      continue;
    }
    const prev = current.at(-1);
    if (prev && closed && Math.abs(d.x - prev.x) > layout.perimeter / 2) {
      // Cruza el cierre: se dibuja hasta el borde y se continúa desde el otro extremo.
      const P = layout.perimeter;
      const forward = d.x < prev.x; // prev cerca del final, d cerca del inicio
      const span = forward ? P - prev.x + d.x : prev.x + P - d.x;
      const t = (forward ? P - prev.x : prev.x) / span;
      const vCut = prev.y + (d.y - prev.y) * t;
      current.push({ x: forward ? P : 0, y: vCut });
      flush();
      current.push({ x: forward ? 0 : P, y: vCut });
    }
    current.push(d);
  }
  flush();
  return runs;
}

/** Pared más cercana a un punto de planta, si está a menos de `toleranceMm`. */
export function nearestWall(layout: RoomLayout, p: Point, toleranceMm: number): { wall: WallGeometry; u: number; distance: number } | null {
  let best: { wall: WallGeometry; u: number; distance: number } | null = null;
  for (const wall of layout.walls) {
    if (wall.length <= 0) continue;
    const u = Math.min(wall.length, Math.max(0, (p.x - wall.start.x) * wall.dir.x + (p.y - wall.start.y) * wall.dir.y));
    const q = wallPointInPlan(wall, u);
    const distance = Math.hypot(p.x - q.x, p.y - q.y);
    if (distance <= toleranceMm && (!best || distance < best.distance)) best = { wall, u, distance };
  }
  return best;
}

/** Ángulo (0–90°) respecto a la horizontal de cada tramo pared–pared de una misma pared. */
export function wallSegmentAngles(path: readonly PathPoint[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (a?.surface === 'wall' && b?.surface === 'wall' && a.wall_id === b.wall_id) {
      const du = Math.abs(b.u - a.u);
      const dv = Math.abs(b.v - a.v);
      if (du + dv > 0) out.push((Math.atan2(dv, du) * 180) / Math.PI);
    }
  }
  return out;
}

/** Paredes por las que pasa un recorrido (sin repetir, en orden). */
export function wallsOnPath(path: readonly PathPoint[]): string[] {
  const ids: string[] = [];
  for (const p of path) if (p.surface === 'wall' && !ids.includes(p.wall_id)) ids.push(p.wall_id);
  return ids;
}

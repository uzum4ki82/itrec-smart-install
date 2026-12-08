import type { RoomLayout, WallGeometry } from './roomLayout';
import { wallPointInPlan } from './roomLayout';

/**
 * Recorridos de canalización. Un recorrido es una lista de puntos; cada punto está
 * sobre una pared (u, v en mm) o sobre el techo o el suelo (x, y en planta, mm).
 * La longitud es la suma determinista de sus segmentos (nunca una estimación).
 */
export type PathPoint =
  | { readonly surface: 'wall'; readonly wall_id: string; readonly u: number; readonly v: number }
  | { readonly surface: 'ceiling' | 'floor'; readonly x: number; readonly y: number };

export interface SegmentLength {
  readonly index: number;
  readonly lengthMm: number;
  /** Segmento que no está apoyado en una superficie (atravesaría el aire). */
  readonly valid: boolean;
  readonly reason?: string;
}

/** Tolerancia para considerar que un punto de pared está en el borde con techo o suelo. */
export const EDGE_TOLERANCE_MM = 15;

function wallById(layout: RoomLayout, id: string): WallGeometry | undefined {
  return layout.walls.find((w) => w.id === id);
}

/** Distancia por las paredes desarrolladas (sigue el perímetro por el camino más corto). */
function alongWalls(layout: RoomLayout, a: WallGeometry, ua: number, va: number, b: WallGeometry, ub: number, vb: number): number {
  const sa = a.offset + ua;
  const sb = b.offset + ub;
  let ds = Math.abs(sb - sa);
  if (layout.closureErrorMm < 1 && layout.perimeter > 0) ds = Math.min(ds, layout.perimeter - ds);
  return Math.hypot(ds, vb - va);
}

export function segmentLength(layout: RoomLayout, p: PathPoint, q: PathPoint, index = 0): SegmentLength {
  if (p.surface === 'wall' && q.surface === 'wall') {
    const a = wallById(layout, p.wall_id);
    const b = wallById(layout, q.wall_id);
    if (!a || !b) return { index, lengthMm: 0, valid: false, reason: 'Pared inexistente' };
    return { index, lengthMm: alongWalls(layout, a, p.u, p.v, b, q.u, q.v), valid: true };
  }
  if (p.surface !== 'wall' && q.surface !== 'wall') {
    if (p.surface !== q.surface) return { index, lengthMm: 0, valid: false, reason: 'No se puede pasar del techo al suelo sin bajar por una pared' };
    return { index, lengthMm: Math.hypot(q.x - p.x, q.y - p.y), valid: true };
  }
  // Pared ↔ techo/suelo: el punto de pared debe estar en el borde correspondiente.
  const wp = p.surface === 'wall' ? p : (q as Extract<PathPoint, { surface: 'wall' }>);
  const hp = p.surface === 'wall' ? (q as Extract<PathPoint, { surface: 'ceiling' | 'floor' }>) : p;
  const wall = wallById(layout, wp.wall_id);
  if (!wall) return { index, lengthMm: 0, valid: false, reason: 'Pared inexistente' };
  const edgeV = hp.surface === 'ceiling' ? wall.height : 0;
  if (Math.abs(wp.v - edgeV) > EDGE_TOLERANCE_MM) {
    return { index, lengthMm: 0, valid: false, reason: hp.surface === 'ceiling' ? 'Para pasar al techo, el punto de la pared debe estar arriba del todo' : 'Para pasar al suelo, el punto de la pared debe estar abajo del todo' };
  }
  const plan = wallPointInPlan(wall, wp.u);
  return { index, lengthMm: Math.hypot(hp.x - plan.x, hp.y - plan.y), valid: true };
}

export interface RouteMeasure {
  readonly lengthMm: number;
  readonly segments: readonly SegmentLength[];
  readonly valid: boolean;
}

export function measureRoute(layout: RoomLayout, path: readonly PathPoint[]): RouteMeasure {
  const segments: SegmentLength[] = [];
  for (let i = 1; i < path.length; i++) segments.push(segmentLength(layout, path[i - 1] as PathPoint, path[i] as PathPoint, i - 1));
  const lengthMm = Math.round(segments.reduce((s, x) => s + x.lengthMm, 0) * 10) / 10;
  return { lengthMm, segments, valid: path.length >= 2 && segments.every((s) => s.valid) };
}

export interface SurfaceBreakdown extends RouteMeasure {
  /** Longitud por paredes (incluye las bajadas y subidas). */
  readonly wallMm: number;
  readonly ceilingMm: number;
  readonly floorMm: number;
}

/** Reparte la longitud de un recorrido entre paredes, techo y suelo. */
export function surfaceBreakdown(layout: RoomLayout, path: readonly PathPoint[]): SurfaceBreakdown {
  const m = measureRoute(layout, path);
  let wallMm = 0;
  let ceilingMm = 0;
  let floorMm = 0;
  m.segments.forEach((seg, i) => {
    const a = path[i] as PathPoint;
    const b = path[i + 1] as PathPoint;
    if (a.surface === 'wall' && b.surface === 'wall') wallMm += seg.lengthMm;
    else if (a.surface === 'floor' || b.surface === 'floor') floorMm += seg.lengthMm;
    else ceilingMm += seg.lengthMm;
  });
  return { ...m, wallMm, ceilingMm, floorMm };
}

/** Coordenadas en el desarrollo de alzados (s a lo largo del perímetro, v altura). */
export function toDeveloped(layout: RoomLayout, p: Extract<PathPoint, { surface: 'wall' }>): { s: number; v: number } | null {
  const wall = wallById(layout, p.wall_id);
  return wall ? { s: wall.offset + p.u, v: p.v } : null;
}

/** Del desarrollo a una pared concreta. Los bordes compartidos se asignan a la pared siguiente. */
export function fromDeveloped(layout: RoomLayout, s: number, v: number): Extract<PathPoint, { surface: 'wall' }> | null {
  for (const wall of layout.walls) {
    if (s >= wall.offset - 1e-6 && s <= wall.offset + wall.length + 1e-6) {
      const u = Math.min(wall.length, Math.max(0, s - wall.offset));
      return { surface: 'wall', wall_id: wall.id, u, v: Math.min(wall.height, Math.max(0, v)) };
    }
  }
  return null;
}

/** Ajuste ortogonal: si el segmento está a menos de `toleranceDeg` de horizontal o vertical, se endereza. */
export function snapOrthogonal(prev: { x: number; y: number }, next: { x: number; y: number }, toleranceDeg = 8): { x: number; y: number } {
  const dx = next.x - prev.x;
  const dy = next.y - prev.y;
  const angle = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI);
  if (angle <= toleranceDeg || angle >= 180 - toleranceDeg) return { x: next.x, y: prev.y };
  if (Math.abs(angle - 90) <= toleranceDeg) return { x: prev.x, y: next.y };
  return next;
}

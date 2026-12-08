import type { PathPoint } from './routePath';
import type { RoomLayout } from './roomLayout';

type WallPoint = Extract<PathPoint, { surface: 'wall' }>;
const wallOf = (layout: RoomLayout, id: string) => layout.walls.find((w) => w.id === id);

/** Paredes que recorre un tramo horizontal o inclinado por el desarrollo (camino más corto si la habitación cierra). */
export function wallsBetween(layout: RoomLayout, a: WallPoint, b: WallPoint): string[] {
  const wa = wallOf(layout, a.wall_id);
  const wb = wallOf(layout, b.wall_id);
  if (!wa || !wb) return [];
  const sa = wa.offset + a.u;
  const sb = wb.offset + b.u;
  const P = layout.perimeter;
  const closed = layout.closureErrorMm < 1 && P > 0;
  const forwardLen = (sb - sa + P) % P;
  let intervals: [number, number][];
  if (!closed) intervals = [[Math.min(sa, sb), Math.max(sa, sb)]];
  else if (Math.abs(sb - sa) <= P / 2) intervals = [[Math.min(sa, sb), Math.max(sa, sb)]];
  else if (forwardLen < P / 2) intervals = [[sa, P], [0, sb]];
  else intervals = [[sb, P], [0, sa]];
  return layout.walls.filter((w) => intervals.some(([lo, hi]) => w.offset < hi - 1e-6 && w.offset + w.length > lo + 1e-6) || w.id === a.wall_id || w.id === b.wall_id).map((w) => w.id);
}

export function wallsOnRoute(layout: RoomLayout, path: readonly PathPoint[]): string[] {
  const ids: string[] = [];
  const add = (id: string) => {
    if (!ids.includes(id)) ids.push(id);
  };
  for (let i = 0; i < path.length; i++) {
    const p = path[i] as PathPoint;
    if (p.surface === 'wall') add(p.wall_id);
    const q = path[i + 1];
    if (p.surface === 'wall' && q?.surface === 'wall' && p.wall_id !== q.wall_id) wallsBetween(layout, p, q).forEach(add);
  }
  return layout.walls.filter((w) => ids.includes(w.id)).map((w) => w.id);
}

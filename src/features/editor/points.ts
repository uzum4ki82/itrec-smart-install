import { wallPointInPlan, type RoomLayout } from '@/domain/installation/roomLayout';
import { fromDeveloped, snapOrthogonal, type PathPoint } from '@/domain/installation/routePath';
import { developedPoint } from '@/domain/installation/views';
import type { ElementRow } from '@/data/model';
import type { Placement } from '@/data/repositories/installation';

/** Rejilla de colocación: los toques se redondean a 1 cm. */
export const GRID_MM = 10;
const snap = (mm: number) => Math.round(mm / GRID_MM) * GRID_MM;

export function snapToGrid(p: PathPoint): PathPoint {
  return p.surface === 'wall' ? { ...p, u: snap(p.u), v: snap(p.v) } : { ...p, x: snap(p.x), y: snap(p.y) };
}

export function elementPoint(e: ElementRow): PathPoint | null {
  if (e.surface === 'wall') return e.wall_id && e.u_mm !== null && e.v_mm !== null ? { surface: 'wall', wall_id: e.wall_id, u: e.u_mm, v: e.v_mm } : null;
  return e.x_mm !== null && e.y_mm !== null ? { surface: e.surface, x: e.x_mm, y: e.y_mm } : null;
}

export function placementOf(p: PathPoint): Placement {
  return p.surface === 'wall' ? { surface: 'wall', wallId: p.wall_id, u: p.u, v: p.v } : { surface: p.surface, x: p.x, y: p.y };
}

export function placementPatch(p: PathPoint): Pick<ElementRow, 'surface' | 'wall_id' | 'u_mm' | 'v_mm' | 'x_mm' | 'y_mm'> {
  return p.surface === 'wall'
    ? { surface: 'wall', wall_id: p.wall_id, u_mm: p.u, v_mm: p.v, x_mm: null, y_mm: null }
    : { surface: p.surface, wall_id: null, u_mm: null, v_mm: null, x_mm: p.x, y_mm: p.y };
}

/** Ajuste ortogonal del nuevo punto respecto al anterior (en alzados desarrollados o en planta). */
export function snapNext(layout: RoomLayout, prev: PathPoint | undefined, next: PathPoint): PathPoint {
  if (!prev) return next;
  if (prev.surface === 'wall' && next.surface === 'wall') {
    const a = developedPoint(layout, prev);
    const b = developedPoint(layout, next);
    if (!a || !b) return next;
    const s = snapOrthogonal(a, b);
    return fromDeveloped(layout, s.x, s.y) ?? next;
  }
  if (prev.surface !== 'wall' && next.surface === prev.surface) {
    const s = snapOrthogonal(prev, next);
    return { ...next, x: s.x, y: s.y };
  }
  if (prev.surface !== 'wall' && next.surface === 'wall') {
    // Del techo (o suelo) a una pared: se endereza en planta y se vuelve a proyectar sobre la pared.
    const wall = layout.walls.find((w) => w.id === next.wall_id);
    if (!wall) return next;
    const q = wallPointInPlan(wall, next.u);
    const s = snapOrthogonal(prev, q);
    const u = (s.x - wall.start.x) * wall.dir.x + (s.y - wall.start.y) * wall.dir.y;
    return { ...next, u: Math.min(wall.length, Math.max(0, u)) };
  }
  return next;
}

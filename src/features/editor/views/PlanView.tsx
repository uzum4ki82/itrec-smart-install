import { useMemo } from 'react';
import { nearestWall, planFrame, planPoint } from '@/domain/installation/views';
import type { PathPoint } from '@/domain/installation/routePath';
import { routePath } from '@/data/repositories/installation';
import { PhotoCanvas, type Handle, type Polyline } from '@/features/photos/PhotoCanvas';
import { elementHandles, handleEvents, routeLines, vertexHandles, type Project, type Unproject } from './common';
import { NAVY, STRUCTURAL, type DesignViewProps } from './types';

/** Distancia a la que un toque en planta se engancha a una pared (bajada desde el techo o subida desde el suelo). */
const WALL_SNAP_MM = 150;

/** Planta de la habitación: techo o suelo, con las paredes como contorno. */
export function PlanView(props: DesignViewProps & { readonly surface: 'ceiling' | 'floor'; readonly snapToWalls: boolean }) {
  const { layout, structural, surface } = props;
  const frame = useMemo(() => planFrame(layout), [layout]);
  const project: Project = (p) => {
    const q = planPoint(layout, p);
    return q ? frame.toCanvas(q) : null;
  };
  const unproject: Unproject = (c) => {
    const q = frame.fromCanvas(c);
    if (props.snapToWalls) {
      const hit = nearestWall(layout, q, WALL_SNAP_MM);
      if (hit) return { surface: 'wall', wall_id: hit.wall.id, u: hit.u, v: surface === 'ceiling' ? hit.wall.height : 0 };
    }
    const { minX, minY, maxX, maxY } = layout.bounds;
    if (q.x < minX || q.x > maxX || q.y < minY || q.y > maxY) return null;
    return { surface, x: q.x, y: q.y };
  };

  // Un elemento de pared arrastrado en planta se desliza por su pared (conserva su altura).
  const moveElement = (id: string, p: PathPoint) => {
    const e = props.elements.find((x) => x.id === id);
    if (e?.surface !== 'wall' || p.surface === 'wall') return props.onMoveElement(id, p);
    const hit = nearestWall(layout, { x: p.x, y: p.y }, 600);
    if (hit) props.onMoveElement(id, { surface: 'wall', wall_id: hit.wall.id, u: hit.u, v: e.v_mm ?? 0 });
  };
  const walls: Polyline[] = layout.walls.map((w) => ({
    points: [w.start, w.end].map(frame.toCanvas),
    color: structural.get(w.id) === 'yes' ? STRUCTURAL : NAVY,
    width: 4,
  }));
  const labels: Handle[] = layout.walls.map((w) => ({
    id: `lbl:${w.id}`,
    fixed: true,
    point: frame.toCanvas({ x: (w.start.x + w.end.x) / 2 - w.dir.y * 120, y: (w.start.y + w.end.y) / 2 + w.dir.x * 120 }),
    label: w.label,
    color: structural.get(w.id) === 'yes' ? STRUCTURAL : NAVY,
  }));
  // En planta solo se muestran la superficie activa y lo que está en las paredes.
  const visible = {
    ...props,
    elements: props.elements.filter((e) => e.surface === 'wall' || e.surface === surface),
    routes: props.routes.filter((r) => routePath(r).every((p) => p.surface === 'wall' || p.surface === surface)),
  };
  const toPlan = (path: readonly PathPoint[]) => {
    const pts = path.map((p) => planPoint(layout, p)).filter((p) => p !== null);
    return pts.length >= 2 ? [pts.map(frame.toCanvas)] : [];
  };

  return (
    <PhotoCanvas
      width={frame.width}
      height={frame.height}
      lines={[...walls, ...routeLines(visible, toPlan)]}
      handles={[...labels, ...elementHandles(visible, project), ...vertexHandles(visible, project)]}
      ariaLabel={surface === 'ceiling' ? 'Planta del techo' : 'Planta del suelo'}
      {...handleEvents({ ...props, onMoveElement: moveElement }, unproject)}
    />
  );
}

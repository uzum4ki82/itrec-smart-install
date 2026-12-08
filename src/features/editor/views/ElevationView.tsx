import { useMemo } from 'react';
import { fromDeveloped } from '@/domain/installation/routePath';
import { developedPoint, elevationFrame, elevationRuns } from '@/domain/installation/views';
import { PhotoCanvas, type Handle, type Polyline } from '@/features/photos/PhotoCanvas';
import { elementHandles, handleEvents, routeLines, vertexHandles, type Project, type Unproject } from './common';
import { NAVY, STRUCTURAL, type DesignViewProps } from './types';

const EDGE_SNAP_MM = 150;

/** Alzados desarrollados: todas las paredes una tras otra, a escala, vistas desde dentro. */
export function ElevationView(props: DesignViewProps) {
  const { layout, structural } = props;
  const frame = useMemo(() => elevationFrame(layout), [layout]);
  const project: Project = (p) => {
    if (p.surface !== 'wall') return null;
    const d = developedPoint(layout, p);
    return d ? frame.toCanvas(d) : null;
  };
  const unproject: Unproject = (c) => {
    const d = frame.fromCanvas(c);
    // Un toque un poco por encima o por debajo de la pared se lleva al borde (techo o suelo).
    if (d.x < -1 || d.x > layout.perimeter + 1 || d.y < -EDGE_SNAP_MM) return null;
    const wp = fromDeveloped(layout, d.x, d.y);
    const wall = wp && layout.walls.find((w) => w.id === wp.wall_id);
    return wall && d.y <= wall.height + EDGE_SNAP_MM ? wp : null;
  };

  const walls: Polyline[] = layout.walls.map((w) => ({
    points: [
      { x: w.offset, y: 0 },
      { x: w.offset + w.length, y: 0 },
      { x: w.offset + w.length, y: w.height },
      { x: w.offset, y: w.height },
    ].map(frame.toCanvas),
    closed: true,
    color: structural.get(w.id) === 'yes' ? STRUCTURAL : NAVY,
    width: 2,
  }));
  const labels: Handle[] = layout.walls.map((w) => ({
    id: `lbl:${w.id}`,
    fixed: true,
    point: frame.toCanvas({ x: w.offset + 60, y: w.height + 40 }),
    label: `Pared ${w.label}${structural.get(w.id) === 'yes' ? ' · estructural' : ''}`,
    color: structural.get(w.id) === 'yes' ? STRUCTURAL : NAVY,
  }));

  return (
    <PhotoCanvas
      width={frame.width}
      height={frame.height}
      lines={[...walls, ...routeLines(props, (path) => elevationRuns(layout, path).map((run) => run.map(frame.toCanvas)))]}
      handles={[...labels, ...elementHandles(props, project), ...vertexHandles(props, project)]}
      ariaLabel="Alzados desarrollados de la habitación"
      {...handleEvents(props, unproject)}
    />
  );
}

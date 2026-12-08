import { useMemo } from 'react';
import { applyHomography, invert, type Mat3 } from '@/domain/geometry/homography';
import type { PathPoint } from '@/domain/installation/routePath';
import type { PhotoRow } from '@/data/model';
import { PhotoCanvas, type Polyline } from '@/features/photos/PhotoCanvas';
import { usePhotoUrl } from '@/features/photos/usePhotoUrl';
import { Alert } from '@/ui/Alert';
import { LoadingRows } from '@/ui/Page';
import { elementHandles, handleEvents, routeLines, vertexHandles, type Project, type Unproject } from './common';
import type { DesignViewProps } from './types';

/**
 * Foto calibrada de una pared. Lo dibujado se proyecta con la homografía de la calibración
 * (pared → foto) y los toques vuelven a la pared con su inversa: la foto solo es otra vista.
 */
export function PhotoView(props: DesignViewProps & { readonly photo: PhotoRow }) {
  const { photo, layout } = props;
  const url = usePhotoUrl(photo);
  const wall = layout.walls.find((w) => w.id === photo.wall_id);
  const h = photo.homography as Mat3 | null;
  const inverse = useMemo(() => (h ? invert(h) : null), [h]);

  if (!h || !inverse || !wall) return <Alert tone="warning">Esta foto no está calibrada: calíbrala para dibujar sobre ella.</Alert>;
  if (url.status === 'loading') return <LoadingRows />;
  if (url.status === 'unavailable') return <Alert tone="warning">{url.message}</Alert>;

  const project: Project = (p) => (p.surface === 'wall' && p.wall_id === wall.id ? applyHomography(h, { x: p.u, y: p.v }) : null);
  const unproject: Unproject = (c) => {
    const q = applyHomography(inverse, c);
    if (q.x < -1 || q.x > wall.length + 1 || q.y < -1 || q.y > wall.height + 1) return null;
    return { surface: 'wall', wall_id: wall.id, u: Math.min(wall.length, Math.max(0, q.x)), v: Math.min(wall.height, Math.max(0, q.y)) };
  };
  // Tramos consecutivos sobre esta pared: una recta en la pared es una recta en la foto.
  const runs = (path: readonly PathPoint[]) => {
    const out: { x: number; y: number }[][] = [];
    let cur: { x: number; y: number }[] = [];
    for (const p of path) {
      const q = project(p);
      if (q) cur.push(q);
      else {
        if (cur.length >= 2) out.push(cur);
        cur = [];
      }
    }
    if (cur.length >= 2) out.push(cur);
    return out;
  };
  const outline: Polyline = {
    points: [
      { x: 0, y: 0 },
      { x: wall.length, y: 0 },
      { x: wall.length, y: wall.height },
      { x: 0, y: wall.height },
    ].map((p) => applyHomography(h, p)),
    closed: true,
    color: '#ffffff',
    dash: true,
    width: 2,
  };

  return (
    <PhotoCanvas
      url={url.url}
      width={photo.width_px}
      height={photo.height_px}
      lines={[outline, ...routeLines(props, runs)]}
      handles={[...elementHandles(props, project), ...vertexHandles(props, project)]}
      ariaLabel={`Foto de la pared ${wall.label}`}
      {...handleEvents(props, unproject)}
    />
  );
}

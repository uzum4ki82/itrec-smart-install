import type { Point } from '@/domain/geometry/homography';
import type { PathPoint } from '@/domain/installation/routePath';
import type { Handle, Polyline } from '@/features/photos/PhotoCanvas';
import { routePath } from '@/data/repositories/installation';
import { CHANNELS, ELEMENT_TYPES } from '../labels';
import { elementPoint } from '../points';
import { DRAFT, PROPOSAL, type DesignViewProps } from './types';

/** Proyección de un punto del modelo a la vista (null si no se ve en ella). */
export type Project = (p: PathPoint) => Point | null;
/** De un punto de la vista al modelo (null si cae fuera de una superficie). */
export type Unproject = (p: Point) => PathPoint | null;

export function elementHandles(props: DesignViewProps, project: Project): Handle[] {
  const out: Handle[] = [];
  for (const e of props.elements) {
    const mp = elementPoint(e);
    const p = mp ? project(mp) : null;
    if (!p) continue;
    const t = ELEMENT_TYPES[e.type];
    // Las propuestas de IA se ven en morado y con «?» hasta que el instalador las acepta.
    const proposed = e.status === 'proposed';
    out.push({
      id: `el:${e.id}`,
      point: p,
      label: proposed ? `${t.short}?` : t.short,
      color: proposed ? PROPOSAL : t.color,
      selected: props.selection?.kind === 'element' && props.selection.id === e.id,
    });
  }
  return out;
}

/** Puntos del recorrido seleccionado (arrastrables) y del recorrido en curso. */
export function vertexHandles(props: DesignViewProps, project: Project): Handle[] {
  const out: Handle[] = [];
  const sel = props.selection?.kind === 'route' ? props.routes.find((r) => r.id === props.selection?.id) : undefined;
  if (sel) {
    routePath(sel).forEach((pt, i) => {
      const p = project(pt);
      if (p) out.push({ id: `v:${sel.id}:${i}`, point: p, color: CHANNELS[sel.channel_type].color, label: String(i + 1) });
    });
  }
  props.draft.forEach((pt, i) => {
    const p = project(pt);
    if (p) out.push({ id: `d:${i}`, point: p, color: DRAFT, label: i === 0 ? 'Inicio' : undefined });
  });
  return out;
}

export function routeLines(props: DesignViewProps, runs: (path: readonly PathPoint[]) => Point[][]): Polyline[] {
  const out: Polyline[] = [];
  for (const r of props.routes) {
    const selected = props.selection?.kind === 'route' && props.selection.id === r.id;
    for (const pts of runs(routePath(r))) out.push({ id: r.id, points: pts, color: CHANNELS[r.channel_type].color, width: selected ? 6 : 3 });
  }
  for (const pts of runs(props.draft)) out.push({ points: pts, color: DRAFT, width: 3, dash: true });
  return out;
}

export function handleEvents(props: DesignViewProps, unproject: Unproject) {
  return {
    onTapHandle(id: string) {
      if (id.startsWith('el:')) props.onTapElement(id.slice(3));
    },
    onDropHandle(id: string, p: Point) {
      const mp = unproject(p);
      if (!mp) return;
      if (id.startsWith('el:')) props.onMoveElement(id.slice(3), mp);
      else if (id.startsWith('v:')) {
        const [, routeId = '', index = '0'] = id.split(':');
        props.onMoveVertex(routeId, Number(index), mp);
      }
    },
    onTapLine: props.onTapRoute,
    onTap(p: Point) {
      const mp = unproject(p);
      if (mp) props.onPoint(mp);
    },
  };
}

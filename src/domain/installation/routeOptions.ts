import type { Point } from '@/domain/geometry/homography';
import type { RoomLayout, WallGeometry } from './roomLayout';
import { wallPointInPlan } from './roomLayout';
import { measureRoute, type PathPoint } from './routePath';
import type { DesignWarning } from './rules';
import { developedPoint, planPoint, wallSegmentAngles } from './views';

/**
 * Alternativas de recorrido entre dos puntos, calculadas de forma determinista.
 * No se optimiza solo por distancia: cada alternativa lleva metros de roza, metros de
 * canalización, curvas, paredes atravesadas, avisos constructivos y accesibilidad, y se
 * indica cuál es la mejor para cada criterio. La elección es siempre del instalador.
 */
export type Channel = 'embedded_tube' | 'surface_tube' | 'trunking';
type WallPoint = Extract<PathPoint, { surface: 'wall' }>;

export interface RouteRequest {
  readonly layout: RoomLayout;
  readonly from: PathPoint;
  readonly to: PathPoint;
  readonly channel: Channel;
  readonly structural: ReadonlyMap<string, 'yes' | 'no' | 'unknown'>;
  /** Elementos a evitar (puertas, ventanas, obstáculos, zonas a inspeccionar). */
  readonly avoid: readonly { readonly point: PathPoint; readonly label: string; readonly clearanceMm: number }[];
  /** Hay falso techo registrable: lo que va por el techo queda oculto y accesible. */
  readonly falseCeiling: boolean;
  /** Distancia de la banda horizontal superior al techo (parámetro de diseño, configurable). */
  readonly topBandOffsetMm: number;
}

export interface RouteOption {
  readonly id: 'top-band' | 'ceiling' | 'floor' | 'vertical-first' | 'horizontal-first' | 'straight';
  readonly label: string;
  readonly path: readonly PathPoint[];
  readonly lengthMm: number;
  /** Longitud sobre paredes que sería roza si la canalización es empotrada. */
  readonly chaseMm: number;
  readonly ceilingMm: number;
  readonly floorMm: number;
  readonly bends: number;
  readonly walls: readonly string[];
  /** Fracción (0–1) de la longitud que queda accesible después (superficie, canaleta o falso techo). */
  readonly accessibility: number;
  readonly warnings: readonly DesignWarning[];
  readonly blocked: boolean;
}

export type Criterion = 'chase' | 'length' | 'material' | 'complexity' | 'accessibility';

export const CRITERIA: Record<Criterion, string> = {
  chase: 'Menos roza',
  length: 'Menos canalización',
  material: 'Menos material',
  complexity: 'Más sencilla de ejecutar',
  accessibility: 'Más accesible para mantenimiento',
};

const wallOf = (layout: RoomLayout, id: string) => layout.walls.find((w) => w.id === id);

/** Quita puntos repetidos y los intermedios alineados (no son curvas). */
export function simplifyPath(layout: RoomLayout, path: readonly PathPoint[]): PathPoint[] {
  const same = (a: PathPoint, b: PathPoint) =>
    a.surface === 'wall' && b.surface === 'wall'
      ? a.wall_id === b.wall_id && Math.abs(a.u - b.u) < 0.5 && Math.abs(a.v - b.v) < 0.5
      : a.surface !== 'wall' && b.surface === a.surface && Math.abs(a.x - (b as typeof a).x) < 0.5 && Math.abs(a.y - (b as typeof a).y) < 0.5;
  const out: PathPoint[] = [];
  for (const p of path) if (!out.length || !same(out.at(-1) as PathPoint, p)) out.push(p);
  // Alineados en el mismo plano (desarrollo de paredes o planta).
  const coord = (p: PathPoint): Point | null => (p.surface === 'wall' ? developedPoint(layout, p) : { x: p.x, y: p.y });
  for (let i = out.length - 2; i >= 1; i--) {
    const [a, b, c] = [out[i - 1], out[i], out[i + 1]] as [PathPoint, PathPoint, PathPoint];
    const planeOf = (p: PathPoint) => (p.surface === 'wall' ? 'wall' : p.surface);
    if (planeOf(a) !== planeOf(b) || planeOf(b) !== planeOf(c)) continue;
    const [pa, pb, pc] = [coord(a), coord(b), coord(c)];
    if (!pa || !pb || !pc) continue;
    const cross = (pb.x - pa.x) * (pc.y - pb.y) - (pb.y - pa.y) * (pc.x - pb.x);
    if (Math.abs(cross) < 1) out.splice(i, 1);
  }
  return out;
}

/** Paredes que recorre un tramo horizontal o inclinado por el desarrollo (camino más corto si la habitación cierra). */
function wallsBetween(layout: RoomLayout, a: WallPoint, b: WallPoint): string[] {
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

function wallsOnRoute(layout: RoomLayout, path: readonly PathPoint[]): string[] {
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

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function analyse(req: RouteRequest, id: RouteOption['id'], label: string, raw: readonly PathPoint[]): RouteOption {
  const { layout } = req;
  const path = simplifyPath(layout, raw);
  const m = measureRoute(layout, path);
  let wallMm = 0;
  let ceilingMm = 0;
  let floorMm = 0;
  for (let i = 0; i < m.segments.length; i++) {
    const a = path[i] as PathPoint;
    const b = path[i + 1] as PathPoint;
    const len = m.segments[i]?.lengthMm ?? 0;
    if (a.surface === 'wall' && b.surface === 'wall') wallMm += len;
    else if (a.surface === 'floor' || b.surface === 'floor') floorMm += len;
    else ceilingMm += len;
  }
  const walls = wallsOnRoute(layout, path);
  const embedded = req.channel === 'embedded_tube';
  const warnings: DesignWarning[] = [];
  if (!m.valid) warnings.push({ severity: 'block', code: 'geometry', message: 'Algún tramo no se apoya en una superficie.' });
  if (embedded) {
    for (const id of walls) {
      const w = wallOf(layout, id);
      const s = req.structural.get(id) ?? 'unknown';
      if (s === 'yes') warnings.push({ severity: 'block', code: 'structural', message: `Roza en la pared ${w?.label}, marcada como estructural.` });
      else if (s === 'unknown') warnings.push({ severity: 'warn', code: 'structural-unknown', message: `Pared ${w?.label}: no se sabe si es estructural.` });
    }
    if (ceilingMm > 0 && !req.falseCeiling) {
      warnings.push({ severity: 'block', code: 'slab', message: 'Por el techo sin falso techo habría que rozar el forjado: no se propone sin revisión técnica. Usa tubo en superficie o canaleta.' });
    }
    if (floorMm > 0) warnings.push({ severity: 'warn', code: 'floor', message: 'Por el suelo: comprueba la solera y el tipo de pavimento antes de rozar.' });
  }
  // Paso junto a puertas, ventanas, obstáculos o zonas a inspeccionar (en el mismo plano).
  for (const item of req.avoid) {
    for (let i = 0; i + 1 < path.length; i++) {
      const a = path[i] as PathPoint;
      const b = path[i + 1] as PathPoint;
      let d: number | null = null;
      if (item.point.surface === 'wall' && a.surface === 'wall' && b.surface === 'wall') {
        const [pa, pb, pi] = [developedPoint(layout, a), developedPoint(layout, b), developedPoint(layout, item.point)];
        if (pa && pb && pi && walls.includes(item.point.wall_id)) d = distanceToSegment(pi, pa, pb);
      } else if (item.point.surface !== 'wall' && a.surface === item.point.surface && b.surface === item.point.surface) {
        d = distanceToSegment(item.point, a, b);
      }
      if (d !== null && d < item.clearanceMm) {
        warnings.push({ severity: 'warn', code: 'near', message: `Pasa junto a ${item.label}: revisa el trazado.` });
        break;
      }
    }
  }
  const angles = wallSegmentAngles(path);
  if (embedded && angles.some((x) => x > 1 && x < 89)) warnings.push({ severity: 'info', code: 'diagonal', message: 'Tramos inclinados: mejor en horizontal o vertical.' });
  const accessibleMm = req.channel === 'embedded_tube' ? (req.falseCeiling ? ceilingMm : 0) : m.lengthMm;
  return {
    id,
    label,
    path,
    lengthMm: m.lengthMm,
    chaseMm: embedded ? Math.round(wallMm + floorMm) : 0,
    ceilingMm: Math.round(ceilingMm),
    floorMm: Math.round(floorMm),
    bends: Math.max(0, path.length - 2),
    walls,
    accessibility: m.lengthMm > 0 ? Math.min(1, accessibleMm / m.lengthMm) : 0,
    warnings,
    blocked: warnings.some((w) => w.severity === 'block'),
  };
}

function edge(wall: WallGeometry, p: WallPoint, surface: 'ceiling' | 'floor'): [WallPoint, PathPoint] {
  const v = surface === 'ceiling' ? wall.height : 0;
  const plan = wallPointInPlan(wall, p.u);
  return [{ ...p, v }, { surface, x: plan.x, y: plan.y }];
}

/** Recorrido en L sobre techo o suelo (dos tramos rectos paralelos a los ejes). */
function planL(a: Point, b: Point, surface: 'ceiling' | 'floor'): PathPoint[] {
  return [
    { surface, x: a.x, y: a.y },
    { surface, x: b.x, y: a.y },
    { surface, x: b.x, y: b.y },
  ];
}

export function generateRouteOptions(req: RouteRequest): RouteOption[] {
  const { layout, from, to } = req;
  const options: RouteOption[] = [];
  const wa = from.surface === 'wall' ? wallOf(layout, from.wall_id) : undefined;
  const wb = to.surface === 'wall' ? wallOf(layout, to.wall_id) : undefined;

  if (from.surface === 'wall' && to.surface === 'wall' && wa && wb) {
    const band = Math.max(0, Math.min(wa.height, wb.height) - req.topBandOffsetMm);
    options.push(analyse(req, 'top-band', 'Banda horizontal superior', [from, { ...from, v: band }, { ...to, v: band }, to]));
    options.push(analyse(req, 'vertical-first', 'En L: vertical y luego horizontal', [from, { ...from, v: to.v }, to]));
    options.push(analyse(req, 'horizontal-first', 'En L: horizontal y luego vertical', [from, { ...to, v: from.v }, to]));
    for (const surface of ['ceiling', 'floor'] as const) {
      const [aEdge, aPlan] = edge(wa, from, surface);
      const [bEdge, bPlan] = edge(wb, to, surface);
      const pa = planPoint(layout, aPlan) as Point;
      const pb = planPoint(layout, bPlan) as Point;
      options.push(analyse(req, surface, surface === 'ceiling' ? 'Por el techo' : 'Por el suelo', [from, aEdge, ...planL(pa, pb, surface), bEdge, to]));
    }
  } else if (from.surface === 'wall' && wa && to.surface !== 'wall') {
    const [aEdge, aPlan] = edge(wa, from, to.surface);
    options.push(analyse(req, to.surface === 'ceiling' ? 'ceiling' : 'floor', to.surface === 'ceiling' ? 'Subida y por el techo' : 'Bajada y por el suelo', [from, aEdge, ...planL(aPlan as Point, to, to.surface)]));
  } else if (to.surface === 'wall' && wb && from.surface !== 'wall') {
    const [bEdge, bPlan] = edge(wb, to, from.surface);
    options.push(analyse(req, from.surface === 'ceiling' ? 'ceiling' : 'floor', from.surface === 'ceiling' ? 'Por el techo y bajada' : 'Por el suelo y subida', [...planL(from, bPlan as Point, from.surface), bEdge, to]));
  } else if (from.surface !== 'wall' && to.surface === from.surface) {
    options.push(analyse(req, 'straight', 'Recto', [from, to]));
    options.push(analyse(req, 'horizontal-first', 'En L', planL(from, to, from.surface)));
  }
  // Sin duplicados (misma geometría).
  const seen = new Set<string>();
  return options.filter((o) => {
    const key = JSON.stringify(o.path);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Mejor alternativa viable para cada criterio (las bloqueadas no se recomiendan nunca). */
export function bestByCriterion(options: readonly RouteOption[]): Partial<Record<Criterion, RouteOption['id']>> {
  const viable = options.filter((o) => !o.blocked);
  const pick = (score: (o: RouteOption) => number[]) =>
    viable.length
      ? viable.reduce((best, o) => {
          const [a, b] = [score(o), score(best)];
          for (let i = 0; i < a.length; i++) if ((a[i] as number) !== (b[i] as number)) return (a[i] as number) < (b[i] as number) ? o : best;
          return best;
        }).id
      : undefined;
  const out: Partial<Record<Criterion, RouteOption['id']>> = {};
  const set = (c: Criterion, id: RouteOption['id'] | undefined) => {
    if (id) out[c] = id;
  };
  set('chase', pick((o) => [o.chaseMm, o.lengthMm]));
  set('length', pick((o) => [o.lengthMm, o.bends]));
  // Material: canalización más accesorios (cada curva suele pedir un accesorio o más tubo).
  set('material', pick((o) => [o.lengthMm + o.bends * MATERIAL_BEND_EQUIVALENT_MM, o.chaseMm]));
  set('complexity', pick((o) => [o.warnings.filter((w) => w.severity === 'warn').length, o.walls.length, o.bends, o.chaseMm]));
  set('accessibility', pick((o) => [-o.accessibility, o.lengthMm]));
  return out;
}

/** Equivalencia de una curva en metros de tubo para comparar material (parámetro de comparación, no de compra). */
export const MATERIAL_BEND_EQUIVALENT_MM = 300;

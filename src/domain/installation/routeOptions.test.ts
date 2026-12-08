import { describe, expect, it } from 'vitest';
import { buildRoomLayout, type WallInput } from './roomLayout';
import { bestByCriterion, generateRouteOptions, simplifyPath, type RouteRequest } from './routeOptions';
import type { PathPoint } from './routePath';

const wall = (id: string, order: number, length: number): WallInput => ({
  id, label: id, order_index: order, length_mm: length, height_mm: null,
  start_x_mm: null, start_y_mm: null, end_x_mm: null, end_y_mm: null,
});
const layout = buildRoomLayout([wall('A', 0, 4000), wall('B', 1, 3000), wall('C', 2, 4000), wall('D', 3, 3000)], 2500);
const noStructural = new Map([['A', 'no'], ['B', 'no'], ['C', 'no'], ['D', 'no']] as const);

const req = (over: Partial<RouteRequest> = {}): RouteRequest => ({
  layout,
  from: { surface: 'wall', wall_id: 'A', u: 1000, v: 300 },
  to: { surface: 'wall', wall_id: 'A', u: 3000, v: 1100 },
  channel: 'embedded_tube',
  structural: noStructural,
  avoid: [],
  falseCeiling: false,
  topBandOffsetMm: 300,
  ...over,
});
const byId = (opts: ReturnType<typeof generateRouteOptions>, id: string) => opts.find((o) => o.id === id);

describe('alternativas de recorrido', () => {
  it('simplifica puntos repetidos y alineados', () => {
    const path: PathPoint[] = [
      { surface: 'wall', wall_id: 'A', u: 0, v: 300 },
      { surface: 'wall', wall_id: 'A', u: 0, v: 300 },
      { surface: 'wall', wall_id: 'A', u: 1000, v: 300 },
      { surface: 'wall', wall_id: 'A', u: 2000, v: 300 },
    ];
    expect(simplifyPath(layout, path)).toHaveLength(2);
  });

  it('misma pared: banda superior, dos L, techo y suelo con longitudes deterministas', () => {
    const opts = generateRouteOptions(req());
    expect(opts.map((o) => o.id)).toEqual(['top-band', 'vertical-first', 'horizontal-first', 'ceiling', 'floor']);
    // L: 2000 horizontal + 800 vertical.
    expect(byId(opts, 'vertical-first')?.lengthMm).toBeCloseTo(2800, 6);
    expect(byId(opts, 'vertical-first')?.bends).toBe(1);
    // Banda a 2200: subir 1900, 2000 horizontal, bajar 1100.
    expect(byId(opts, 'top-band')?.lengthMm).toBeCloseTo(5000, 6);
    expect(byId(opts, 'top-band')?.chaseMm).toBe(5000);
    // Techo sin falso techo y tubo empotrado: bloqueado (forjado).
    expect(byId(opts, 'ceiling')?.blocked).toBe(true);
    expect(byId(opts, 'ceiling')?.warnings.some((w) => w.code === 'slab')).toBe(true);
    expect(byId(opts, 'floor')?.warnings.some((w) => w.code === 'floor')).toBe(true);
  });

  it('pared estructural: bloquea todas las alternativas con roza en ella', () => {
    const opts = generateRouteOptions(req({ structural: new Map([['A', 'yes']]) }));
    for (const o of opts) expect(o.blocked).toBe(true);
    expect(bestByCriterion(opts)).toEqual({});
  });

  it('estructura desconocida: avisa sin bloquear', () => {
    const opts = generateRouteOptions(req({ structural: new Map() }));
    const l = byId(opts, 'vertical-first');
    expect(l?.blocked).toBe(false);
    expect(l?.warnings.some((w) => w.code === 'structural-unknown')).toBe(true);
  });

  it('con falso techo el techo es viable y el más accesible', () => {
    const opts = generateRouteOptions(req({ falseCeiling: true }));
    const ceiling = byId(opts, 'ceiling');
    expect(ceiling?.blocked).toBe(false);
    expect(ceiling?.ceilingMm).toBeGreaterThan(0);
    expect(ceiling?.accessibility).toBeGreaterThan(0);
    const best = bestByCriterion(opts);
    expect(best.accessibility).toBe('ceiling');
    expect(best.length).toBe('vertical-first');
  });

  it('canaleta: sin roza, todo accesible', () => {
    const opts = generateRouteOptions(req({ channel: 'trunking' }));
    for (const o of opts) {
      expect(o.chaseMm).toBe(0);
      expect(o.accessibility).toBeCloseTo(1, 6);
      expect(o.blocked).toBe(false);
    }
    expect(bestByCriterion(opts).chase).toBe('vertical-first');
  });

  it('entre paredes cuenta las paredes atravesadas por el camino más corto', () => {
    const opts = generateRouteOptions(req({
      from: { surface: 'wall', wall_id: 'A', u: 3500, v: 300 },
      to: { surface: 'wall', wall_id: 'C', u: 500, v: 300 },
    }));
    expect(byId(opts, 'top-band')?.walls).toEqual(['A', 'B', 'C']);
  });

  it('avisa al pasar junto a una puerta', () => {
    const opts = generateRouteOptions(req({
      avoid: [{ point: { surface: 'wall', wall_id: 'A', u: 2000, v: 1100 }, label: 'Puerta', clearanceMm: 200 }],
    }));
    expect(byId(opts, 'horizontal-first')?.warnings.some((w) => w.code === 'near')).toBe(false);
    expect(byId(opts, 'vertical-first')?.warnings.some((w) => w.code === 'near')).toBe(true);
  });

  it('de pared a techo y de techo a techo', () => {
    const up = generateRouteOptions(req({ to: { surface: 'ceiling', x: 2000, y: 1500 }, falseCeiling: true }));
    expect(up).toHaveLength(1);
    // Sube 2200 por la pared A (u=1000 → plano x=1000,y=0), luego 1000 + 1500 en L.
    expect(up[0]?.lengthMm).toBeCloseTo(2200 + 1000 + 1500, 6);
    const flat = generateRouteOptions(req({ from: { surface: 'ceiling', x: 500, y: 500 }, to: { surface: 'ceiling', x: 2500, y: 2000 }, channel: 'surface_tube' }));
    expect(flat.map((o) => o.id)).toEqual(['straight', 'horizontal-first']);
    expect(flat[0]?.lengthMm).toBeCloseTo(2500, 6);
    expect(bestByCriterion(flat).length).toBe('straight');
  });
});

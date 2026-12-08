import { describe, expect, it } from 'vitest';
import { buildRoomLayout, type WallInput } from './roomLayout';
import { fromDeveloped, measureRoute, snapOrthogonal, type PathPoint } from './routePath';
import { routeWarnings } from './rules';

const wall = (id: string, order: number, length: number | null): WallInput => ({
  id, label: id, order_index: order, length_mm: length, height_mm: null,
  start_x_mm: null, start_y_mm: null, end_x_mm: null, end_y_mm: null,
});

const rect = buildRoomLayout([wall('A', 0, 4000), wall('B', 1, 3000), wall('C', 2, 4000), wall('D', 3, 3000)], 2500);

describe('buildRoomLayout', () => {
  it('encadena una estancia rectangular que cierra', () => {
    expect(rect.perimeter).toBe(14000);
    expect(rect.closureErrorMm).toBeCloseTo(0, 6);
    expect(rect.walls.map((w) => w.offset)).toEqual([0, 4000, 7000, 11000]);
    expect(rect.walls[1]?.start).toEqual({ x: 4000, y: 0 });
    expect(rect.walls[2]?.end).toEqual({ x: 0, y: 3000 });
    expect(rect.walls.every((w) => w.height === 2500)).toBe(true);
  });
  it('avisa si no cierra o faltan medidas', () => {
    const open = buildRoomLayout([wall('A', 0, 4000), wall('B', 1, 3000), wall('C', 2, 3900), wall('D', 3, 3000)], 2500);
    expect(open.closureErrorMm).toBeCloseTo(100, 6);
    expect(buildRoomLayout([wall('A', 0, null)], null).missing).toEqual(['A']);
  });
});

describe('measureRoute', () => {
  it('suma segmentos en la misma pared', () => {
    const path: PathPoint[] = [
      { surface: 'wall', wall_id: 'A', u: 500, v: 300 },
      { surface: 'wall', wall_id: 'A', u: 500, v: 2500 },
    ];
    expect(measureRoute(rect, path)).toMatchObject({ lengthMm: 2200, valid: true });
  });
  it('dobla esquinas por el desarrollo de las paredes', () => {
    const path: PathPoint[] = [
      { surface: 'wall', wall_id: 'A', u: 3500, v: 1100 },
      { surface: 'wall', wall_id: 'B', u: 700, v: 1100 },
    ];
    expect(measureRoute(rect, path).lengthMm).toBe(1200);
  });
  it('usa el camino más corto al cerrar la estancia (D → A)', () => {
    const path: PathPoint[] = [
      { surface: 'wall', wall_id: 'D', u: 2800, v: 300 },
      { surface: 'wall', wall_id: 'A', u: 200, v: 300 },
    ];
    expect(measureRoute(rect, path).lengthMm).toBe(400);
  });
  it('sube al techo desde el borde superior y recorre el techo', () => {
    const path: PathPoint[] = [
      { surface: 'wall', wall_id: 'A', u: 1000, v: 1100 },
      { surface: 'wall', wall_id: 'A', u: 1000, v: 2500 },
      { surface: 'ceiling', x: 1000, y: 1500 },
    ];
    expect(measureRoute(rect, path)).toMatchObject({ lengthMm: 1400 + 1500, valid: true });
  });
  it('marca como no válido un tramo que atraviesa el aire', () => {
    const path: PathPoint[] = [
      { surface: 'wall', wall_id: 'A', u: 1000, v: 1100 },
      { surface: 'ceiling', x: 1000, y: 1500 },
    ];
    const m = measureRoute(rect, path);
    expect(m.valid).toBe(false);
    expect(m.segments[0]?.reason).toMatch(/arriba del todo/);
  });
});

describe('desarrollo y ajuste', () => {
  it('convierte del desarrollo a la pared y recorta a sus límites', () => {
    expect(fromDeveloped(rect, 4500, 3000)).toEqual({ surface: 'wall', wall_id: 'B', u: 500, v: 2500 });
  });
  it('endereza tramos casi horizontales o verticales', () => {
    expect(snapOrthogonal({ x: 0, y: 0 }, { x: 1000, y: 60 })).toEqual({ x: 1000, y: 0 });
    expect(snapOrthogonal({ x: 0, y: 0 }, { x: 50, y: 1000 })).toEqual({ x: 0, y: 1000 });
    expect(snapOrthogonal({ x: 0, y: 0 }, { x: 500, y: 500 })).toEqual({ x: 500, y: 500 });
  });
});

describe('routeWarnings', () => {
  it('bloquea rozas en paredes estructurales y pide inspección si no se sabe', () => {
    const w = routeWarnings({ channelType: 'embedded_tube', walls: [{ label: 'A', structural: 'yes' }, { label: 'B', structural: 'unknown' }], wallSegmentAngles: [0, 90], valid: true });
    expect(w.map((x) => [x.severity, x.code])).toEqual([['block', 'structural'], ['warn', 'structural-unknown'], ['info', 'hidden']]);
  });
  it('en superficie no aplica la regla de rozas', () => {
    const w = routeWarnings({ channelType: 'trunking', walls: [{ label: 'A', structural: 'yes' }], wallSegmentAngles: [45], valid: true });
    expect(w.map((x) => x.code)).toEqual(['hidden']);
  });
});

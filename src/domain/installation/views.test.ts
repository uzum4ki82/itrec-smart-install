import { describe, expect, it } from 'vitest';
import { buildRoomLayout, type WallInput } from './roomLayout';
import { elevationFrame, elevationRuns, nearestWall, planFrame, planPoint, wallSegmentAngles, wallsOnPath } from './views';

const wall = (id: string, order: number, length: number): WallInput => ({
  id, label: id, order_index: order, length_mm: length, height_mm: null,
  start_x_mm: null, start_y_mm: null, end_x_mm: null, end_y_mm: null,
});
const rect = buildRoomLayout([wall('A', 0, 4000), wall('B', 1, 3000), wall('C', 2, 4000), wall('D', 3, 3000)], 2500);

describe('vistas del editor', () => {
  it('los marcos de alzado y planta son reversibles', () => {
    for (const f of [elevationFrame(rect), planFrame(rect)]) {
      const p = { x: 1234.5, y: 678.9 };
      const back = f.fromCanvas(f.toCanvas(p));
      expect(back.x).toBeCloseTo(p.x, 6);
      expect(back.y).toBeCloseTo(p.y, 6);
    }
    expect(elevationFrame(rect).toCanvas({ x: 0, y: 2500 })).toEqual({ x: 300, y: 300 });
  });
  it('un punto de pared cae sobre su línea en planta', () => {
    expect(planPoint(rect, { surface: 'wall', wall_id: 'B', u: 1000, v: 0 })).toEqual({ x: 4000, y: 1000 });
  });
  it('parte en dos el tramo que cruza el cierre del perímetro', () => {
    const runs = elevationRuns(rect, [
      { surface: 'wall', wall_id: 'D', u: 2500, v: 1000 },
      { surface: 'wall', wall_id: 'A', u: 500, v: 1000 },
    ]);
    expect(runs).toEqual([
      [{ x: 13500, y: 1000 }, { x: 14000, y: 1000 }],
      [{ x: 0, y: 1000 }, { x: 500, y: 1000 }],
    ]);
  });
  it('los puntos de techo cortan los tramos de alzado', () => {
    const runs = elevationRuns(rect, [
      { surface: 'wall', wall_id: 'A', u: 500, v: 300 },
      { surface: 'wall', wall_id: 'A', u: 500, v: 2500 },
      { surface: 'ceiling', x: 500, y: 1000 },
    ]);
    expect(runs).toHaveLength(1);
  });
  it('encuentra la pared más cercana en planta', () => {
    const hit = nearestWall(rect, { x: 3950, y: 1500 }, 100);
    expect(hit?.wall.id).toBe('B');
    expect(hit?.u).toBeCloseTo(1500, 6);
    expect(nearestWall(rect, { x: 2000, y: 1500 }, 100)).toBeNull();
  });
  it('ángulos de tramos y paredes recorridas', () => {
    const path = [
      { surface: 'wall', wall_id: 'A', u: 0, v: 0 },
      { surface: 'wall', wall_id: 'A', u: 1000, v: 1000 },
      { surface: 'wall', wall_id: 'B', u: 0, v: 1000 },
    ] as const;
    expect(wallSegmentAngles(path)).toEqual([45]);
    expect(wallsOnPath(path)).toEqual(['A', 'B']);
  });
});

import { describe, expect, it } from 'vitest';
import { countBends, itcBt21Warnings, minTubeDiameterMm, tubeDiameterWarning, type TubeConductors } from './normative';
import { buildRoomLayout, type WallInput } from './roomLayout';
import type { PathPoint } from './routePath';

const wall = (id: string, order: number, length: number): WallInput => ({
  id, label: id, order_index: order, length_mm: length, height_mm: null,
  start_x_mm: null, start_y_mm: null, end_x_mm: null, end_y_mm: null,
});
const layout = buildRoomLayout([wall('A', 0, 4000), wall('B', 1, 3000), wall('C', 2, 4000), wall('D', 3, 3000)], 2500);
const w = (id: string, u: number, v: number): PathPoint => ({ surface: 'wall', wall_id: id, u, v });
const codes = (path: PathPoint[], channel: 'embedded_tube' | 'surface_tube' | 'trunking' = 'embedded_tube') => itcBt21Warnings(layout, path, channel).map((x) => x.code);

describe('ITC-BT-21', () => {
  it('cuenta vértices y esquinas dobladas como curvas', () => {
    expect(countBends(layout, [w('A', 1000, 300), w('A', 1000, 2200), w('C', 500, 2200), w('C', 500, 300)])).toBe(4); // 2 vértices + 2 esquinas
    expect(countBends(layout, [w('A', 1000, 300), w('A', 1000, 2200)])).toBe(0);
  });
  it('más de 3 curvas entre registros es un aviso obligatorio (no aplica a canaleta)', () => {
    const path = [w('A', 1000, 300), w('A', 1000, 2200), w('C', 500, 2200), w('C', 500, 300)];
    expect(codes(path)).toContain('itc-bt-21-curves');
    expect(codes(path, 'surface_tube')).toContain('itc-bt-21-curves');
    expect(codes(path, 'trunking')).toEqual([]);
    expect(codes([w('A', 1000, 300), w('A', 1000, 2200), w('A', 3000, 2200), w('A', 3000, 300)])).not.toContain('itc-bt-21-curves');
  });
  it('más de 15 m sin registro', () => {
    const hall = buildRoomLayout([wall('A', 0, 12000), wall('B', 1, 3000), wall('C', 2, 12000), wall('D', 3, 3000)], 2500);
    const run = (to: number) => [w('A', 0, 2200), w('A', to, 2200)];
    expect(itcBt21Warnings(hall, run(12000), 'surface_tube').map((x) => x.code)).toEqual([]);
    expect(itcBt21Warnings(hall, [w('A', 0, 300), w('A', 0, 2200), w('B', 1500, 2200)], 'surface_tube').map((x) => x.code)).toEqual(['itc-bt-21-registers']); // 1,9 + 13,5 m
  });
  it('recomienda horizontales a 50 cm como máximo de suelo o techo (solo empotrado)', () => {
    const mid = [w('A', 1000, 1100), w('A', 3000, 1100)];
    expect(codes(mid)).toEqual(['itc-bt-21-horizontal']);
    expect(itcBt21Warnings(layout, mid, 'embedded_tube')[0]?.severity).toBe('info');
    expect(codes(mid, 'surface_tube')).toEqual([]);
    expect(codes([w('A', 1000, 2000), w('A', 3000, 2000)])).toEqual([]); // a 50 cm del techo
    expect(codes([w('A', 1000, 500), w('A', 3000, 500)])).toEqual([]); // a 50 cm del suelo
  });
});

describe('ITC-BT-21: diámetro mínimo del tubo', () => {
  const c = (section: number | null, extra: Partial<TubeConductors> = {}): TubeConductors => ({ conductor_section_mm2: section, phase_conductors: 1, has_neutral: true, has_protective: true, ...extra });
  it('lee las tablas 2 y 5 por sección y número de conductores', () => {
    expect(minTubeDiameterMm('embedded_tube', c(2.5))).toBe(20); // 3 conductores, tabla 5
    expect(minTubeDiameterMm('surface_tube', c(2.5))).toBe(16); // tabla 2
    expect(minTubeDiameterMm('embedded_tube', c(1.5))).toBe(16);
    expect(minTubeDiameterMm('embedded_tube', c(6, { phase_conductors: 3 }))).toBe(25); // 5 conductores
  });
  it('no inventa fuera de la tabla', () => {
    expect(minTubeDiameterMm('trunking', c(2.5))).toBeNull();
    expect(minTubeDiameterMm('embedded_tube', c(null))).toBeNull();
    expect(minTubeDiameterMm('embedded_tube', c(25))).toBeNull();
    expect(minTubeDiameterMm('embedded_tube', c(2.5, { phase_conductors: 4 }))).toBeNull(); // 6 conductores
  });
  it('avisa si el tubo es menor que el mínimo', () => {
    expect(tubeDiameterWarning('embedded_tube', 16, c(2.5))?.message).toContain('20 mm como mínimo');
    expect(tubeDiameterWarning('embedded_tube', 20, c(2.5))).toBeNull();
    expect(tubeDiameterWarning('embedded_tube', null, c(2.5))).toBeNull();
  });
});

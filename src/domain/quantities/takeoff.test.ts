import { describe, expect, it } from 'vitest';
import { buildRoomLayout, type WallInput } from '@/domain/installation/roomLayout';
import { computeTakeoff, type TakeoffCircuit, type TakeoffElement, type TakeoffRoute } from './takeoff';

const wall = (id: string, order: number, length: number): WallInput => ({
  id, label: id, order_index: order, length_mm: length, height_mm: null,
  start_x_mm: null, start_y_mm: null, end_x_mm: null, end_y_mm: null,
});
const layout = buildRoomLayout([wall('A', 0, 4000), wall('B', 1, 3000), wall('C', 2, 4000), wall('D', 3, 3000)], 2500);
const rooms = [{ id: 'r1', name: 'Dormitorio', layout }];

const el = (id: string, type: string, u: number, v: number, over: Partial<TakeoffElement> = {}): TakeoffElement => ({
  id, room_id: 'r1', status: 'accepted', circuit_id: 'c1', type, surface: 'wall', wall_id: 'A', u_mm: u, v_mm: v, ...over,
});
const route = (id: string, path: TakeoffRoute['path'], over: Partial<TakeoffRoute> = {}): TakeoffRoute => ({
  id, room_id: 'r1', status: 'accepted', circuit_id: 'c1', channel_type: 'embedded_tube', nominal_diameter_mm: 20, path, ...over,
});
const c1: TakeoffCircuit = { id: 'c1', code: 'C2', conductor_section_mm2: 2.5, phase_conductors: 1, has_neutral: true, has_protective: true };

// Enchufe en A (1000, 300) que sube al techo: 2200 mm de pared.
const up = route('rt1', [
  { surface: 'wall', wall_id: 'A', u: 1000, v: 300 },
  { surface: 'wall', wall_id: 'A', u: 1000, v: 2500 },
]);
const line = (t: ReturnType<typeof computeTakeoff>, key: string) => t.lines.find((l) => l.key === key);

describe('mediciones', () => {
  it('roza, tubo y conductores por sección y función, con reserva separada', () => {
    const t = computeTakeoff({ rooms, elements: [el('e1', 'socket', 1000, 300)], routes: [up], circuits: [c1] });
    expect(line(t, 'chase:wall')).toMatchObject({ geometric: 2.2, reserve: 0, installed: 2.2, purchase: 3 });
    expect(line(t, 'channel:embedded_tube:20')).toMatchObject({ description: 'Tubo corrugado empotrado Ø20 mm', installed: 2.2 });
    // Un conductor por función: 2,2 m + 0,2 m en cada extremo.
    for (const role of ['fase', 'neutro', 'protección']) {
      expect(line(t, `conductor:2.5:${role}`)).toMatchObject({ geometric: 2.2, reserve: 0.4, installed: 2.6, purchase: 3 });
    }
    expect(line(t, 'conductor:2.5:fase')?.sources).toEqual([{ kind: 'route', id: 'rt1', roomId: 'r1', amount: 2.6 }]);
    expect(line(t, 'mechanism:socket')?.installed).toBe(1);
    // La caja del enchufe se deduce por regla, enlazada al enchufe.
    expect(line(t, 'box:mechanism_box')).toMatchObject({ installed: 1, sources: [{ kind: 'element', id: 'e1', roomId: 'r1', amount: 1 }] });
    expect(line(t, 'box:mechanism_box')?.rule).toBeTruthy();
    expect(t.warnings).toEqual([]);
  });

  it('no duplica la caja si está dibujada en el mismo sitio', () => {
    const t = computeTakeoff({ rooms, elements: [el('e1', 'socket', 1000, 300), el('b1', 'mechanism_box', 1010, 300)], routes: [], circuits: [] });
    expect(line(t, 'box:mechanism_box')?.installed).toBe(1);
    expect(line(t, 'box:mechanism_box')?.sources.map((s) => s.id)).toEqual(['b1']);
  });

  it('solo cuenta lo aceptado y avisa de las propuestas', () => {
    const t = computeTakeoff({
      rooms,
      elements: [el('e1', 'socket', 1000, 300, { status: 'proposed' }), el('e2', 'switch', 500, 1100, { status: 'rejected' })],
      routes: [{ ...up, status: 'proposed' }],
      circuits: [c1],
    });
    expect(t.lines).toEqual([]);
    expect(t.warnings).toEqual([{ code: 'proposed', message: expect.any(String), refs: ['e1', 'rt1'] }]);
  });

  it('trifásico sin neutro: tres fases y protección', () => {
    const c3: TakeoffCircuit = { ...c1, conductor_section_mm2: 6, phase_conductors: 3, has_neutral: false };
    const t = computeTakeoff({ rooms, elements: [], routes: [up], circuits: [c3] });
    expect(line(t, 'conductor:6:fase')?.installed).toBe(7.8);
    expect(line(t, 'conductor:6:neutro')).toBeUndefined();
    expect(line(t, 'conductor:6:protección')?.installed).toBe(2.6);
  });

  it('avisa de lo que impide calcular el cable y del techo empotrado', () => {
    const toCeiling = route('rt2', [
      { surface: 'wall', wall_id: 'A', u: 2000, v: 2500 },
      { surface: 'ceiling', x: 2000, y: 1500 },
    ], { circuit_id: null, nominal_diameter_mm: null });
    const t = computeTakeoff({ rooms, elements: [], routes: [up, toCeiling], circuits: [{ ...c1, conductor_section_mm2: null }] });
    expect(t.warnings.map((w) => w.code)).toEqual(['no-circuit', 'no-section', 'no-diameter', 'embedded-ceiling']);
    expect(t.lines.some((l) => l.category === 'conductor')).toBe(false);
    expect(line(t, 'chase:wall')?.installed).toBe(2.2); // el techo no suma roza
    expect(line(t, 'channel:embedded_tube:-')?.installed).toBe(1.5);
  });

  it('canaleta: sin roza, ángulos por cambio de dirección y desperdicio configurable', () => {
    const t = computeTakeoff(
      {
        rooms,
        elements: [],
        routes: [route('rt3', [
          { surface: 'wall', wall_id: 'A', u: 500, v: 300 },
          { surface: 'wall', wall_id: 'A', u: 500, v: 2200 },
          { surface: 'wall', wall_id: 'B', u: 1000, v: 2200 },
        ], { channel_type: 'trunking', nominal_diameter_mm: null })],
        circuits: [c1],
      },
      { cableEndReserveMm: 200, wastePct: { channel: 10 } },
    );
    expect(t.lines.some((l) => l.category === 'chase')).toBe(false);
    // 1900 + (3500 + 1000) = 6400 mm; 10 % de desperdicio.
    expect(line(t, 'channel:trunking:-')).toMatchObject({ installed: 6.4, waste: 0.64, purchase: 8 });
    expect(line(t, 'accessory:bend:trunking:-')?.installed).toBe(1);
    expect(t.warnings).toEqual([]);
  });

  it('el recorrido inválido no se mide', () => {
    const bad = route('rt4', [{ surface: 'wall', wall_id: 'A', u: 0, v: 1000 }, { surface: 'ceiling', x: 100, y: 100 }]);
    const t = computeTakeoff({ rooms, elements: [], routes: [bad], circuits: [c1] });
    expect(t.lines).toEqual([]);
    expect(t.counted.routes).toBe(0);
    expect(t.warnings[0]?.code).toBe('invalid');
  });
  it('avisa de tubos más finos que el mínimo de la ITC-BT-21', () => {
    const ok = computeTakeoff({ rooms, elements: [], routes: [up], circuits: [c1] });
    expect(ok.warnings.find((w) => w.code === 'itc-bt-21-diameter')).toBeUndefined();
    const thin = computeTakeoff({ rooms, elements: [], routes: [{ ...up, nominal_diameter_mm: 16 }], circuits: [c1] });
    expect(thin.warnings.find((w) => w.code === 'itc-bt-21-diameter')?.refs).toEqual(['rt1']);
  });
});

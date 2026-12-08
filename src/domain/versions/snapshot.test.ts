import { describe, expect, it } from 'vitest';
import { buildSnapshot, summarizeSnapshot } from './snapshot';

const project = { id: 'p1', title: 'Reforma', version: 4, owner_id: 'u', updated_at: 'x', created_at: 'y' };
const rooms = [
  { id: 'r2', project_id: 'p1', name: 'Cocina', order_index: 1, version: 1 },
  { id: 'r1', project_id: 'p1', name: 'Salón', order_index: 0, version: 2 },
  { id: 'rx', project_id: 'otro', name: 'Ajeno', order_index: 0 },
];
const walls = [
  { id: 'w2', room_id: 'r1', label: 'B', order_index: 1, length_mm: 3000, height_mm: 2500 },
  { id: 'w1', room_id: 'r1', label: 'A', order_index: 0, length_mm: 4000, height_mm: null },
  { id: 'w3', room_id: 'r2', label: 'A', order_index: 0, length_mm: null, height_mm: null },
];

describe('buildSnapshot', () => {
  it('ordena estancias y paredes, excluye otros proyectos y quita campos de sincronización', () => {
    const snap = buildSnapshot({ project, client: null, rooms, walls });
    expect(snap.project).toEqual({ id: 'p1', title: 'Reforma' });
    expect(snap.rooms.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(snap.rooms[0]?.walls.map((w) => w['label'])).toEqual(['A', 'B']);
    expect(snap.rooms[0]).not.toHaveProperty('version');
  });
  it('es determinista', () => {
    const a = JSON.stringify(buildSnapshot({ project, client: null, rooms, walls }));
    const b = JSON.stringify(buildSnapshot({ project, client: null, rooms: [...rooms].reverse(), walls: [...walls].reverse() }));
    expect(a).toBe(b);
  });
  it('resume estancias y paredes medidas', () => {
    expect(summarizeSnapshot(buildSnapshot({ project, client: null, rooms, walls }))).toEqual({ rooms: 2, walls: 3, measuredWalls: 1, elements: 0, routes: 0 });
    const roomId = rooms[0]!.id;
    const full = buildSnapshot({
      project, client: null, rooms, walls,
      elements: [{ id: 'e2', room_id: roomId }, { id: 'e1', room_id: roomId }],
      routes: [{ id: 'r1', room_id: roomId }],
      circuits: [{ id: 'c2', code: 'C2' }, { id: 'c1', code: 'C1' }],
    });
    expect(full.circuits.map((c) => c['code'])).toEqual(['C1', 'C2']);
    expect(full.rooms.find((r) => r.id === roomId)?.elements.map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(summarizeSnapshot(full)).toMatchObject({ elements: 2, routes: 1 });
    // Las versiones guardadas antes de la FASE 5 se siguen leyendo.
    expect(summarizeSnapshot({ schema: 1, rooms: [{ id: 'x', walls: [] }] })).toMatchObject({ rooms: 1, elements: 0 });
    expect(summarizeSnapshot({ schema: 99 })).toBeNull();
  });
});

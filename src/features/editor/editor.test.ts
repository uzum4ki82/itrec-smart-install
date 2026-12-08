import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalDb } from '@/data/local/db';
import type { RepoContext } from '@/data/repositories/common';
import { createCircuit, createElement, createRoute, deleteCircuit, nextCircuitCode } from '@/data/repositories/installation';
import { createProject } from '@/data/repositories/projects';
import { createRoom, deleteRoom, deleteWall } from '@/data/repositories/rooms';
import { SyncEngine } from '@/data/sync/engine';
import { MemoryGateway } from '@/data/sync/memoryGateway';
import { addElementCommand, deleteElementCommand, updateElementCommand } from './commands';
import { EditHistory } from './history';

let db: LocalDb;
let remote: MemoryGateway;
let engine: SyncEngine;
let ctx: RepoContext;
let n = 0;

beforeEach(async () => {
  db = new LocalDb(`editor-${++n}`);
  await db.open();
  remote = new MemoryGateway();
  engine = new SyncEngine(db, remote);
  ctx = { db, userId: 'user-1' };
});

afterEach(async () => {
  await db.delete();
});

async function setup() {
  const project = await createProject(ctx, { title: 'Obra', clientId: null, installationType: 'vivienda' });
  const room = await createRoom(ctx, { projectId: project.id, name: 'Salón', roomType: 'salon', ceilingHeightMm: 2500, wallCount: 4 });
  const walls = await db.walls.where('room_id').equals(room.id).sortBy('order_index');
  return { project, room, walls };
}

describe('diseño de la instalación', () => {
  it('lo dibujado por el instalador nace aceptado y validado por él', async () => {
    const { room, walls } = await setup();
    const e = await createElement(ctx, { roomId: room.id, type: 'socket', placement: { surface: 'wall', wallId: walls[0]!.id, u: 500.04, v: 300 } });
    expect(e).toMatchObject({ origin: 'user_created', status: 'accepted', validated_by: 'user-1', surface: 'wall', u_mm: 500, x_mm: null });
    const c = await createElement(ctx, { roomId: room.id, type: 'light_point', placement: { surface: 'ceiling', x: 1000, y: 1500 } });
    expect(c).toMatchObject({ wall_id: null, u_mm: null, x_mm: 1000, y_mm: 1500 });
  });

  it('se sincroniza en orden con el servidor', async () => {
    const { project, room, walls } = await setup();
    const circuit = await createCircuit(ctx, { projectId: project.id, description: 'Enchufes' });
    expect(circuit.code).toBe('C1');
    const e = await createElement(ctx, { roomId: room.id, type: 'socket', placement: { surface: 'wall', wallId: walls[0]!.id, u: 500, v: 300 }, circuitId: circuit.id });
    await createRoute(ctx, {
      roomId: room.id,
      channelType: 'embedded_tube',
      nominalDiameterMm: 20,
      path: [
        { surface: 'wall', wall_id: walls[0]!.id, u: 500, v: 300 },
        { surface: 'wall', wall_id: walls[0]!.id, u: 500, v: 2500 },
      ],
      circuitId: circuit.id,
      fromElementId: e.id,
    });
    await engine.sync();
    expect(await db.outbox.count()).toBe(0);
    expect(remote.table('elements').size).toBe(1);
    expect(remote.table('routes').size).toBe(1);
    expect(remote.table('circuits').size).toBe(1);
  });

  it('borrar una pared borra sus elementos; borrar la habitación, también los recorridos', async () => {
    const { room, walls } = await setup();
    await createElement(ctx, { roomId: room.id, type: 'socket', placement: { surface: 'wall', wallId: walls[1]!.id, u: 100, v: 300 } });
    await createElement(ctx, { roomId: room.id, type: 'light_point', placement: { surface: 'ceiling', x: 1, y: 1 } });
    await createRoute(ctx, { roomId: room.id, channelType: 'surface_tube', nominalDiameterMm: 16, path: [{ surface: 'ceiling', x: 0, y: 0 }, { surface: 'ceiling', x: 100, y: 0 }] });
    await engine.sync();
    await deleteWall(ctx, walls[1]!.id);
    expect(await db.elements.count()).toBe(1);
    await deleteRoom(ctx, room.id);
    expect(await db.elements.count()).toBe(0);
    expect(await db.routes.count()).toBe(0);
    await engine.sync();
    expect(remote.table('elements').size).toBe(0);
    expect(remote.table('routes').size).toBe(0);
  });

  it('borrar un circuito deja sus elementos sin circuito', async () => {
    const { project, room } = await setup();
    const circuit = await createCircuit(ctx, { projectId: project.id });
    const e = await createElement(ctx, { roomId: room.id, type: 'socket', placement: { surface: 'floor', x: 1, y: 1 }, circuitId: circuit.id });
    await engine.sync();
    await deleteCircuit(ctx, circuit.id);
    expect((await db.elements.get(e.id))?.circuit_id).toBeNull();
    await engine.sync();
    expect(await db.outbox.count()).toBe(0);
    expect(remote.table('elements').get(e.id)?.['circuit_id']).toBeNull();
  });

  it('códigos de circuito libres', () => {
    expect(nextCircuitCode(['C1', 'c2', 'C4'])).toBe('C3');
  });
});

describe('deshacer y rehacer', () => {
  it('crear, mover y borrar se deshacen y rehacen, también tras sincronizar', async () => {
    const { room, walls } = await setup();
    const history = new EditHistory();
    let id = '';
    await history.run(addElementCommand(ctx, { roomId: room.id, type: 'switch', placement: { surface: 'wall', wallId: walls[0]!.id, u: 100, v: 1100 } }, 'Añadir', (r) => (id = r.id)));
    await engine.sync();
    await history.run(updateElementCommand(ctx, id, { u_mm: 100 }, { u_mm: 400 }, 'Mover'));
    expect((await db.elements.get(id))?.u_mm).toBe(400);
    await history.undo();
    expect((await db.elements.get(id))?.u_mm).toBe(100);
    await history.redo();
    expect((await db.elements.get(id))?.u_mm).toBe(400);

    const row = (await db.elements.get(id))!;
    await history.run(await deleteElementCommand(ctx, row, 'Borrar'));
    expect(await db.elements.get(id)).toBeUndefined();
    await engine.sync();
    expect(remote.table('elements').has(id)).toBe(false);
    await history.undo();
    expect((await db.elements.get(id))?.u_mm).toBe(400);
    await engine.sync();
    expect(remote.table('elements').get(id)?.['u_mm']).toBe(400);

    await history.undo(); // mover
    await history.undo(); // añadir
    expect(await db.elements.get(id)).toBeUndefined();
    expect(history.getState().canUndo).toBe(false);
    await history.redo();
    expect(await db.elements.get(id)).toBeDefined();
    await engine.sync();
    expect(await db.outbox.count()).toBe(0);
    expect(remote.table('elements').get(id)?.['u_mm']).toBe(100);
  });

  it('una orden nueva vacía lo que se podía rehacer', async () => {
    const h = new EditHistory();
    let value = 0;
    const set = (to: number, from: number) => ({ label: `=${to}`, redo: async () => void (value = to), undo: async () => void (value = from) });
    await h.run(set(1, 0));
    await h.run(set(2, 1));
    await h.undo();
    expect(h.getState()).toMatchObject({ canRedo: true, redoLabel: '=2' });
    await h.run(set(3, 1));
    expect(h.getState().canRedo).toBe(false);
    expect(value).toBe(3);
  });

  it('borrar un elemento desconecta los recorridos y deshacer los vuelve a conectar', async () => {
    const { room, walls } = await setup();
    const e = await createElement(ctx, { roomId: room.id, type: 'socket', placement: { surface: 'wall', wallId: walls[0]!.id, u: 500, v: 300 } });
    const r = await createRoute(ctx, {
      roomId: room.id,
      channelType: 'embedded_tube',
      nominalDiameterMm: 20,
      path: [{ surface: 'wall', wall_id: walls[0]!.id, u: 500, v: 300 }, { surface: 'wall', wall_id: walls[0]!.id, u: 500, v: 2500 }],
      fromElementId: e.id,
    });
    await engine.sync();
    const h = new EditHistory();
    await h.run(await deleteElementCommand(ctx, e, 'Borrar'));
    expect((await db.routes.get(r.id))?.from_element_id).toBeNull();
    await engine.sync();
    expect(await db.outbox.count()).toBe(0);
    await h.undo();
    expect((await db.routes.get(r.id))?.from_element_id).toBe(e.id);
    await engine.sync();
    expect(await db.outbox.count()).toBe(0);
    expect(remote.table('routes').get(r.id)?.['from_element_id']).toBe(e.id);
  });
});

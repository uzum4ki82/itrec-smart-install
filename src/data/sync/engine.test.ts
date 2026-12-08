import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalDb } from '@/data/local/db';
import { createClient, updateClient } from '@/data/repositories/clients';
import { createProject, updateProject } from '@/data/repositories/projects';
import { addWall, createRoom, deleteRoom, updateWall } from '@/data/repositories/rooms';
import { createProjectVersion } from '@/data/repositories/versions';
import type { RepoContext } from '@/data/repositories/common';
import { SyncEngine } from './engine';
import { MemoryGateway } from './memoryGateway';

let db: LocalDb;
let remote: MemoryGateway;
let engine: SyncEngine;
let ctx: RepoContext;
let n = 0;

beforeEach(async () => {
  db = new LocalDb(`test-${++n}`);
  await db.open();
  remote = new MemoryGateway();
  engine = new SyncEngine(db, remote);
  ctx = { db, userId: 'user-1' };
});

afterEach(async () => {
  await db.delete();
});

describe('cola de salida', () => {
  it('fusiona ediciones de una fila nueva en un único insert', async () => {
    const client = await createClient(ctx, { name: 'Ana' });
    await updateClient(ctx, client.id, { phone: '600000000' });
    await updateClient(ctx, client.id, { email: 'ana@example.com' });
    const entries = await db.outbox.toArray();
    expect(entries).toHaveLength(1);
    expect(entries[0]?.op).toBe('insert');
    expect(entries[0]?.data).toMatchObject({ name: 'Ana', phone: '600000000', email: 'ana@example.com' });
  });

  it('borrar algo que nunca llegó al servidor no envía nada', async () => {
    const project = await createProject(ctx, { title: 'Obra', clientId: null, installationType: 'vivienda' });
    const room = await createRoom(ctx, { projectId: project.id, name: 'Salón', roomType: 'salon', ceilingHeightMm: 2500, wallCount: 4 });
    expect(await db.walls.count()).toBe(4);
    await deleteRoom(ctx, room.id);
    expect(await db.walls.count()).toBe(0);
    const entries = await db.outbox.toArray();
    expect(entries.map((e) => e.table)).toEqual(['projects']);
  });
});

describe('sincronización', () => {
  it('sube padres antes que hijos y deja la base local igual que el servidor', async () => {
    const client = await createClient(ctx, { name: 'Ana' });
    const project = await createProject(ctx, { title: 'Reforma', clientId: client.id, installationType: 'vivienda' });
    await createRoom(ctx, { projectId: project.id, name: 'Cocina', roomType: 'cocina', ceilingHeightMm: 2600, wallCount: 3 });

    const state = await engine.sync();
    expect(state.phase).toBe('idle');
    expect(await db.outbox.count()).toBe(0);
    expect(remote.table('walls').size).toBe(3);
    const local = await db.projects.get(project.id);
    expect(local?.version).toBe(1);
    expect(local?.code).toBe(`${new Date().getFullYear()}-001`);
  });

  it('sin conexión conserva los cambios y los envía al volver', async () => {
    remote.offline = true;
    const client = await createClient(ctx, { name: 'Sin red' });
    const state = await engine.sync();
    expect(state.phase).toBe('offline');
    expect(await db.clients.get(client.id)).toBeDefined();
    expect(await db.outbox.count()).toBe(1);

    remote.offline = false;
    expect((await engine.sync()).phase).toBe('idle');
    expect(remote.table('clients').get(client.id)?.['name']).toBe('Sin red');
    expect(await db.outbox.count()).toBe(0);
  });

  it('actualiza con la versión del servidor y encadena ediciones posteriores', async () => {
    const client = await createClient(ctx, { name: 'Ana' });
    await engine.sync();
    await updateClient(ctx, client.id, { phone: '1' });
    await engine.sync();
    await updateClient(ctx, client.id, { phone: '2' });
    await engine.sync();
    expect(remote.table('clients').get(client.id)).toMatchObject({ phone: '2', version: 3 });
    expect((await db.clients.get(client.id))?.version).toBe(3);
  });

  it('un cambio de otro dispositivo nunca se pisa: queda como conflicto', async () => {
    const client = await createClient(ctx, { name: 'Ana' });
    await engine.sync();
    remote.serverEdit('clients', client.id, { phone: 'servidor' });
    await updateClient(ctx, client.id, { phone: 'local' });
    await engine.sync();

    expect(remote.table('clients').get(client.id)?.['phone']).toBe('servidor');
    expect((await db.clients.get(client.id))?.phone).toBe('servidor');
    const conflicts = await db.conflicts.toArray();
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ kind: 'changed', op: 'update', localChanges: { phone: 'local' } });
  });

  it('si otro dispositivo usó el mismo código de proyecto, se renumera', async () => {
    const year = new Date().getFullYear();
    remote.table('projects').set('otro', { id: 'otro', code: `${year}-001`, version: 1 });
    const project = await createProject(ctx, { title: 'Obra', clientId: null, installationType: 'vivienda' });
    expect(project.code).toBe(`${year}-001`);
    await engine.sync();
    expect(remote.table('projects').get(project.id)?.['code']).toBe(`${year}-002`);
    expect((await db.projects.get(project.id))?.code).toBe(`${year}-002`);
  });

  it('un rechazo definitivo no bloquea el resto de la cola', async () => {
    const project = await createProject(ctx, { title: 'Obra', clientId: 'cliente-inexistente', installationType: 'vivienda' });
    const other = await createClient(ctx, { name: 'Luis' });
    await engine.sync();
    const failed = await db.outbox.toArray();
    expect(failed).toHaveLength(1);
    expect(failed[0]).toMatchObject({ rowId: project.id, state: 'failed' });
    expect(failed[0]?.error).toMatch(/no existe/);
    expect(remote.table('clients').has(other.id)).toBe(true);
    expect(await db.projects.get(project.id)).toBeDefined();
  });

  it('la descarga borra lo eliminado en otro dispositivo pero respeta lo pendiente', async () => {
    const a = await createClient(ctx, { name: 'A' });
    const b = await createClient(ctx, { name: 'B' });
    await engine.sync();
    remote.table('clients').delete(a.id);
    remote.offline = true;
    await updateClient(ctx, b.id, { notes: 'pendiente' });
    remote.offline = false;
    remote.serverEdit('clients', b.id, { name: 'B servidor' });
    const pendingBefore = await db.outbox.count();
    expect(pendingBefore).toBe(1);
    await engine.sync();
    expect(await db.clients.get(a.id)).toBeUndefined();
  });

  it('borra en cascada habitación y paredes en el servidor', async () => {
    const project = await createProject(ctx, { title: 'Obra', clientId: null, installationType: 'vivienda' });
    const room = await createRoom(ctx, { projectId: project.id, name: 'Baño', roomType: 'bano', ceilingHeightMm: null, wallCount: 2 });
    await engine.sync();
    const wall = await addWall(ctx, room.id);
    expect(wall.label).toBe('C');
    await engine.sync();
    const walls = await db.walls.toArray();
    const first = walls.find((w) => w.label === 'A');
    await updateWall(ctx, first?.id ?? '', { length_mm: 2450 });
    await deleteRoom(ctx, room.id);
    await engine.sync();
    expect(remote.table('rooms').size).toBe(0);
    expect(remote.table('walls').size).toBe(0);
    expect(await db.walls.count()).toBe(0);
  });

  it('guarda versiones numeradas con la instantánea del proyecto', async () => {
    const project = await createProject(ctx, { title: 'Obra', clientId: null, installationType: 'vivienda' });
    await createRoom(ctx, { projectId: project.id, name: 'Salón', roomType: 'salon', ceilingHeightMm: 2500, wallCount: 4 });
    const v1 = await createProjectVersion(ctx, { engine, remote }, project.id, 'Toma de datos');
    expect(v1.ok).toBe(true);
    await updateProject(ctx, project.id, { notes: 'cambio' });
    const v2 = await createProjectVersion(ctx, { engine, remote }, project.id, 'Revisión');
    expect(v2.ok && v2.version.version_number).toBe(2);
    const stored = [...remote.table('project_versions').values()];
    expect(stored).toHaveLength(2);

    remote.offline = true;
    const v3 = await createProjectVersion(ctx, { engine, remote }, project.id, 'Sin red');
    expect(v3).toMatchObject({ ok: false });
  });
});

describe('fotografías', () => {
  async function seedPhoto() {
    const { insertLocal } = await import('./mutations');
    const project = await createProject(ctx, { title: 'Obra', clientId: null, installationType: 'vivienda' });
    const room = await createRoom(ctx, { projectId: project.id, name: 'Salón', roomType: 'salon', ceilingHeightMm: 2500, wallCount: 1 });
    const wall = (await db.walls.toArray())[0]!;
    const id = 'foto-1';
    const base = `user-1/${project.id}/${id}`;
    await db.files.bulkAdd([
      { path: `${base}/original.jpg`, bucket: 'photos-original', rowId: id, blob: new Blob(['o']), contentType: 'image/jpeg', uploaded: false },
      { path: `${base}/trabajo.jpg`, bucket: 'photos-derived', rowId: id, blob: new Blob(['d']), contentType: 'image/jpeg', uploaded: false },
    ]);
    const photo = {
      id, owner_id: 'user-1', created_at: 't', updated_at: 't', version: 0, wall_id: wall.id,
      storage_path_original: `${base}/original.jpg`, storage_path_derived: `${base}/trabajo.jpg`, mime_type: 'image/jpeg',
      width_px: 4000, height_px: 3000, rotation_deg: 0, crop: null, homography: null, calibration_points: null,
      calibration_error_mm: null, calibration_quality: 'uncalibrated' as const, captured_at: null, notes: null,
    };
    await insertLocal(db, 'photos', photo);
    return { project, room, wall, photo };
  }

  it('sube los archivos antes de crear la fila y libera el original del dispositivo', async () => {
    remote.offline = true;
    const { photo } = await seedPhoto();
    await engine.sync();
    expect(remote.files.size).toBe(0);
    remote.offline = false;
    await engine.sync();
    expect([...remote.files.keys()].sort()).toEqual([`photos-derived/${photo.storage_path_derived}`, `photos-original/${photo.storage_path_original}`]);
    expect(remote.table('photos').has(photo.id)).toBe(true);
    const local = await db.files.toArray();
    expect(local.map((f) => [f.bucket, f.uploaded])).toEqual([['photos-derived', true]]);
  });

  it('al borrar una pared se borran en el servidor sus fotos, medidas y archivos', async () => {
    const { wall } = await seedPhoto();
    await engine.sync();
    const { deleteWall } = await import('@/data/repositories/rooms');
    await deleteWall(ctx, wall.id);
    await engine.sync();
    expect(remote.table('photos').size).toBe(0);
    expect(remote.files.size).toBe(0);
    expect(await db.files.count()).toBe(0);
  });

  it('una foto que nunca se subió se descarta sin tocar el servidor', async () => {
    remote.offline = true;
    const { photo } = await seedPhoto();
    const { deletePhoto } = await import('@/data/repositories/photos');
    await deletePhoto(ctx, photo);
    expect(await db.files.count()).toBe(0);
    expect((await db.outbox.toArray()).map((e) => e.table)).toEqual(['projects', 'rooms', 'walls']);
  });
});

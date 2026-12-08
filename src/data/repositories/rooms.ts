import { MAX_WALLS_PER_ROOM, nextWallLabel, wallLabel } from '@/domain/projects/walls';
import type { RoomRow, RoomType, WallRow } from '@/data/model';
import { deleteLocal, insertLocal, updateLocal } from '@/data/sync/mutations';
import { baseFields, newId, optionalText, type RepoContext } from './common';
import { photoFiles } from './photos';

export interface RoomInput {
  readonly projectId: string;
  readonly name: string;
  readonly roomType: RoomType;
  readonly ceilingHeightMm: number | null;
  /** Paredes que se crean de inicio (A, B, C…), con la altura del techo si se conoce. */
  readonly wallCount: number;
}

function newWall(userId: string, roomId: string, index: number, label: string, heightMm: number | null): WallRow {
  return {
    ...baseFields(userId),
    id: newId(),
    room_id: roomId,
    label,
    order_index: index,
    length_mm: null,
    height_mm: heightMm,
    start_x_mm: null,
    start_y_mm: null,
    end_x_mm: null,
    end_y_mm: null,
    structural: 'unknown',
    notes: null,
  };
}

export async function createRoom({ db, userId }: RepoContext, input: RoomInput): Promise<RoomRow> {
  const siblings = await db.rooms.where('project_id').equals(input.projectId).toArray();
  const room: RoomRow = {
    ...baseFields(userId),
    id: newId(),
    project_id: input.projectId,
    name: input.name.trim(),
    room_type: input.roomType,
    ceiling_height_mm: input.ceilingHeightMm,
    order_index: siblings.reduce((max, r) => Math.max(max, r.order_index + 1), 0),
    notes: null,
  };
  const count = Math.max(0, Math.min(MAX_WALLS_PER_ROOM, Math.trunc(input.wallCount)));
  await db.transaction('rw', db.rooms, db.walls, db.outbox, async () => {
    await insertLocal(db, 'rooms', room);
    for (let i = 0; i < count; i++) await insertLocal(db, 'walls', newWall(userId, room.id, i, wallLabel(i), input.ceilingHeightMm));
  });
  return room;
}

export function updateRoom({ db }: RepoContext, id: string, patch: Partial<RoomRow>): Promise<void> {
  return updateLocal(db, 'rooms', id, patch);
}

/** Fotos, medidas y elementos que cuelgan de unas paredes (para borrarlos en el dispositivo y sus archivos en el servidor). */
async function wallChildren(db: RepoContext['db'], wallIds: readonly string[]) {
  const photos = await db.photos.where('wall_id').anyOf([...wallIds]).toArray();
  const measurementIds = (await db.measurements.where('wall_id').anyOf([...wallIds]).primaryKeys()) as string[];
  const elementIds = (await db.elements.where('wall_id').anyOf([...wallIds]).primaryKeys()) as string[];
  return {
    descendants: [
      { table: 'photos' as const, ids: photos.map((p) => p.id) },
      { table: 'measurements' as const, ids: measurementIds },
      { table: 'elements' as const, ids: elementIds },
    ],
    files: photos.flatMap(photoFiles),
  };
}

export async function deleteRoom({ db }: RepoContext, id: string): Promise<void> {
  const wallIds = (await db.walls.where('room_id').equals(id).primaryKeys()) as string[];
  const children = await wallChildren(db, wallIds);
  const elementIds = (await db.elements.where('room_id').equals(id).primaryKeys()) as string[];
  const routeIds = (await db.routes.where('room_id').equals(id).primaryKeys()) as string[];
  await deleteLocal(
    db,
    'rooms',
    id,
    [{ table: 'walls', ids: wallIds }, ...children.descendants.filter((d) => d.table !== 'elements'), { table: 'elements', ids: elementIds }, { table: 'routes', ids: routeIds }],
    children.files,
  );
}

export async function addWall({ db, userId }: RepoContext, roomId: string): Promise<WallRow> {
  const room = await db.rooms.get(roomId);
  const walls = await db.walls.where('room_id').equals(roomId).toArray();
  if (walls.length >= MAX_WALLS_PER_ROOM) throw new Error(`Una estancia admite como máximo ${MAX_WALLS_PER_ROOM} paredes.`);
  const order = walls.reduce((max, w) => Math.max(max, w.order_index + 1), 0);
  const wall = newWall(userId, roomId, order, nextWallLabel(walls.map((w) => w.label)), room?.ceiling_height_mm ?? null);
  await insertLocal(db, 'walls', wall);
  return wall;
}

export function updateWall({ db }: RepoContext, id: string, patch: Partial<WallRow>): Promise<void> {
  const clean = { ...patch };
  if ('notes' in clean) clean.notes = optionalText(clean.notes);
  return updateLocal(db, 'walls', id, clean);
}

export async function deleteWall({ db }: RepoContext, id: string): Promise<void> {
  const children = await wallChildren(db, [id]);
  await deleteLocal(db, 'walls', id, children.descendants, children.files);
}

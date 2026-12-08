import { buildRoomLayout } from '@/domain/installation/roomLayout';
import type { TakeoffCircuit, TakeoffElement, TakeoffRoom, TakeoffRoute } from '@/domain/quantities/takeoff';
import type { LocalDb } from '@/data/local/db';
import type { ElementRow, RoomRow, RouteRow } from '@/data/model';
import { routePath } from './installation';

export interface TakeoffData {
  readonly rooms: readonly (TakeoffRoom & { readonly row: RoomRow })[];
  readonly elements: readonly (TakeoffElement & { readonly row: ElementRow })[];
  readonly routes: readonly (TakeoffRoute & { readonly row: RouteRow })[];
  readonly circuits: readonly TakeoffCircuit[];
}

/** Reúne del dispositivo todo lo que necesita el cálculo de mediciones de un proyecto. */
export async function loadTakeoffData(db: LocalDb, projectId: string): Promise<TakeoffData> {
  const rooms = await db.rooms.where('project_id').equals(projectId).sortBy('order_index');
  const roomIds = rooms.map((r) => r.id);
  const [walls, elements, routes, circuits] = await Promise.all([
    db.walls.where('room_id').anyOf(roomIds).toArray(),
    db.elements.where('room_id').anyOf(roomIds).toArray(),
    db.routes.where('room_id').anyOf(roomIds).toArray(),
    db.circuits.where('project_id').equals(projectId).toArray(),
  ]);
  return {
    rooms: rooms.map((row) => ({ id: row.id, name: row.name, layout: buildRoomLayout(walls.filter((w) => w.room_id === row.id), row.ceiling_height_mm), row })),
    elements: elements.map((row) => ({ ...row, row })),
    routes: routes.map((row) => ({ ...row, path: routePath(row), row })),
    circuits,
  };
}

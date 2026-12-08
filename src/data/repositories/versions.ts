import { buildSnapshot } from '@/domain/versions/snapshot';
import type { ProjectVersionRow } from '@/data/model';
import type { RemoteGateway } from '@/data/sync/gateway';
import type { SyncEngine } from '@/data/sync/engine';
import { syncErrorMessage } from '@/data/sync/engine';
import { newId, type RepoContext } from './common';

export type VersionResult = { readonly ok: true; readonly version: ProjectVersionRow } | { readonly ok: false; readonly message: string };

/**
 * Guarda una versión inmutable del proyecto.
 * Exige conexión: primero se sincroniza para que la instantánea coincida con el servidor
 * y el número de versión no se repita entre dispositivos.
 */
export async function createProjectVersion(
  { db }: RepoContext,
  deps: { readonly engine: SyncEngine; readonly remote: RemoteGateway },
  projectId: string,
  reason: string,
): Promise<VersionResult> {
  const why = reason.trim();
  if (!why) return { ok: false, message: 'Indica el motivo de la versión.' };

  const state = await deps.engine.sync();
  if (state.phase !== 'idle') return { ok: false, message: 'Para guardar una versión necesitas conexión. Tus cambios siguen guardados en este dispositivo.' };

  const projectPending = await db.outbox.filter((e) => e.state !== 'inflight').count();
  if (projectPending > 0) return { ok: false, message: 'Hay cambios que no se han podido sincronizar. Revísalos en Inicio antes de guardar una versión.' };

  for (let attempt = 0; attempt < 2; attempt++) {
    const project = await db.projects.get(projectId);
    if (!project) return { ok: false, message: 'El proyecto ya no existe.' };
    const client = project.client_id ? ((await db.clients.get(project.client_id)) ?? null) : null;
    const rooms = await db.rooms.where('project_id').equals(projectId).toArray();
    const walls = await db.walls.where('room_id').anyOf(rooms.map((r) => r.id)).toArray();
    const roomIds = rooms.map((r) => r.id);
    const [photos, circuits, elements, routes] = await Promise.all([
      db.photos.where('wall_id').anyOf(walls.map((w) => w.id)).toArray(),
      db.circuits.where('project_id').equals(projectId).toArray(),
      db.elements.where('room_id').anyOf(roomIds).toArray(),
      db.routes.where('room_id').anyOf(roomIds).toArray(),
    ]);
    const existing = await db.project_versions.where('project_id').equals(projectId).toArray();
    const versionNumber = existing.reduce((max, v) => Math.max(max, v.version_number), 0) + 1;

    const row = {
      id: newId(),
      project_id: projectId,
      version_number: versionNumber,
      reason: why,
      snapshot: buildSnapshot({ project, client, rooms, walls, photos, circuits, elements, routes }) as unknown as ProjectVersionRow['snapshot'],
    };
    const result = await deps.remote.insert('project_versions', row);
    if (result.kind === 'ok' && result.row) {
      const saved = result.row as unknown as ProjectVersionRow;
      await db.project_versions.put(saved);
      return { ok: true, version: saved };
    }
    if (result.kind === 'error' && result.code === '23505' && attempt === 0) {
      await deps.engine.sync(); // otro dispositivo creó esa versión: se recarga y se numera de nuevo
      continue;
    }
    if (result.kind === 'retry') return { ok: false, message: 'Se perdió la conexión al guardar la versión. Inténtalo de nuevo.' };
    if (result.kind === 'error') return { ok: false, message: syncErrorMessage(result.code, result.message) };
    return { ok: false, message: 'No se pudo guardar la versión.' };
  }
  return { ok: false, message: 'No se pudo asignar un número de versión. Inténtalo de nuevo.' };
}

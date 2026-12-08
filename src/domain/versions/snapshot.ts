/**
 * Instantánea inmutable de un proyecto (tabla project_versions.snapshot).
 * Guarda el estado completo del diseño en el momento de crear la versión, ordenado
 * de forma determinista para que dos instantáneas iguales produzcan el mismo JSON.
 */
export const SNAPSHOT_SCHEMA = 1;

type Row = Readonly<Record<string, unknown>> & { readonly id: string };
type Ordered = Row & { readonly order_index: number };

export interface SnapshotInput {
  readonly project: Row;
  readonly client: Row | null;
  readonly rooms: readonly (Ordered & { readonly project_id: string })[];
  readonly walls: readonly (Ordered & { readonly room_id: string })[];
}

export interface ProjectSnapshot {
  readonly schema: typeof SNAPSHOT_SCHEMA;
  readonly project: Row;
  readonly client: Row | null;
  readonly rooms: readonly (Row & { readonly walls: readonly Row[] })[];
}

/** Campos de sincronización que no forman parte del diseño. */
const VOLATILE = new Set(['owner_id', 'version', 'created_at', 'updated_at']);

function clean(row: Row): Row {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(row).sort()) if (!VOLATILE.has(key)) out[key] = row[key];
  return out as Row;
}

function byOrder(a: Ordered, b: Ordered): number {
  return a.order_index - b.order_index || a.id.localeCompare(b.id);
}

export function buildSnapshot(input: SnapshotInput): ProjectSnapshot {
  const rooms = input.rooms
    .filter((r) => r.project_id === input.project.id)
    .slice()
    .sort(byOrder)
    .map((room) => ({
      ...clean(room),
      id: room.id,
      walls: input.walls.filter((w) => w.room_id === room.id).slice().sort(byOrder).map(clean),
    }));
  return { schema: SNAPSHOT_SCHEMA, project: clean(input.project), client: input.client ? clean(input.client) : null, rooms };
}

export interface SnapshotSummary {
  readonly rooms: number;
  readonly walls: number;
  readonly measuredWalls: number;
}

export function summarizeSnapshot(snapshot: unknown): SnapshotSummary | null {
  if (typeof snapshot !== 'object' || snapshot === null) return null;
  const s = snapshot as Partial<ProjectSnapshot>;
  if (s.schema !== SNAPSHOT_SCHEMA || !Array.isArray(s.rooms)) return null;
  let walls = 0;
  let measuredWalls = 0;
  for (const room of s.rooms) {
    for (const wall of room.walls) {
      walls++;
      if (typeof wall['length_mm'] === 'number' && typeof wall['height_mm'] === 'number') measuredWalls++;
    }
  }
  return { rooms: s.rooms.length, walls, measuredWalls };
}

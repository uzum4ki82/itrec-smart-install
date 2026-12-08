/**
 * Instantánea inmutable de un proyecto (tabla project_versions.snapshot).
 * Guarda el estado completo del diseño en el momento de crear la versión, ordenado
 * de forma determinista para que dos instantáneas iguales produzcan el mismo JSON.
 */
/** 2: añade fotos (calibración), circuitos, elementos y recorridos (FASE 5). Se siguen leyendo las de esquema 1. */
export const SNAPSHOT_SCHEMA = 2;

type Row = Readonly<Record<string, unknown>> & { readonly id: string };
type Ordered = Row & { readonly order_index: number };

export interface SnapshotInput {
  readonly project: Row;
  readonly client: Row | null;
  readonly rooms: readonly (Ordered & { readonly project_id: string })[];
  readonly walls: readonly (Ordered & { readonly room_id: string })[];
  readonly photos?: readonly (Row & { readonly wall_id: string })[];
  readonly circuits?: readonly (Row & { readonly code: string })[];
  readonly elements?: readonly (Row & { readonly room_id: string })[];
  readonly routes?: readonly (Row & { readonly room_id: string })[];
}

export interface ProjectSnapshot {
  readonly schema: typeof SNAPSHOT_SCHEMA;
  readonly project: Row;
  readonly client: Row | null;
  readonly circuits: readonly Row[];
  readonly rooms: readonly (Row & { readonly walls: readonly (Row & { readonly photos: readonly Row[] })[]; readonly elements: readonly Row[]; readonly routes: readonly Row[] })[];
}

/** Campos de sincronización que no forman parte del diseño. */
const VOLATILE = new Set(['owner_id', 'version', 'created_at', 'updated_at']);

function clean(row: Row): Row {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(row).sort()) if (!VOLATILE.has(key)) out[key] = row[key];
  return out as Row;
}

function byId(a: Row, b: Row): number {
  return a.id.localeCompare(b.id);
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
      walls: input.walls
        .filter((w) => w.room_id === room.id)
        .slice()
        .sort(byOrder)
        .map((wall) => ({ ...clean(wall), id: wall.id, photos: (input.photos ?? []).filter((p) => p.wall_id === wall.id).slice().sort(byId).map(clean) })),
      elements: (input.elements ?? []).filter((e) => e.room_id === room.id).slice().sort(byId).map(clean),
      routes: (input.routes ?? []).filter((r) => r.room_id === room.id).slice().sort(byId).map(clean),
    }));
  const circuits = (input.circuits ?? []).slice().sort((a, b) => a.code.localeCompare(b.code) || byId(a, b)).map(clean);
  return { schema: SNAPSHOT_SCHEMA, project: clean(input.project), client: input.client ? clean(input.client) : null, circuits, rooms };
}

export interface SnapshotSummary {
  readonly rooms: number;
  readonly walls: number;
  readonly measuredWalls: number;
  readonly elements: number;
  readonly routes: number;
}

export function summarizeSnapshot(snapshot: unknown): SnapshotSummary | null {
  if (typeof snapshot !== 'object' || snapshot === null) return null;
  const s = snapshot as Omit<Partial<ProjectSnapshot>, 'schema' | 'rooms'> & { schema?: number; rooms?: readonly (Row & { walls: readonly Row[]; elements?: readonly Row[]; routes?: readonly Row[] })[] };
  if ((s.schema !== 1 && s.schema !== SNAPSHOT_SCHEMA) || !Array.isArray(s.rooms)) return null;
  let walls = 0;
  let measuredWalls = 0;
  let elements = 0;
  let routes = 0;
  for (const room of s.rooms) {
    elements += Array.isArray(room.elements) ? room.elements.length : 0;
    routes += Array.isArray(room.routes) ? room.routes.length : 0;
    for (const wall of room.walls) {
      walls++;
      if (typeof wall['length_mm'] === 'number' && typeof wall['height_mm'] === 'number') measuredWalls++;
    }
  }
  return { rooms: s.rooms.length, walls, measuredWalls, elements, routes };
}

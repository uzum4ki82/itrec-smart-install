import type { Proposal } from '@/domain/ai/proposals';
import type { PathPoint } from '@/domain/installation/routePath';
import type { ChannelType, CircuitRow, ElementRow, ElementType, RouteRow, SyncTable, RowByTable } from '@/data/model';
import { deleteLocal, insertLocal, updateLocal, UNSYNCED_VERSION } from '@/data/sync/mutations';
import { baseFields, newId, optionalText, type RepoContext } from './common';

/**
 * Diseño de la instalación: circuitos, elementos y recorridos.
 * Lo que dibuja el instalador nace aceptado (origen user_created) y queda firmado con
 * su usuario; el servidor vuelve a sellar la validación con el usuario autenticado.
 */

export type Placement =
  | { readonly surface: 'wall'; readonly wallId: string; readonly u: number; readonly v: number }
  | { readonly surface: 'ceiling' | 'floor'; readonly x: number; readonly y: number };

const round = (mm: number) => Math.round(mm * 10) / 10;

function placementFields(p: Placement): Pick<ElementRow, 'surface' | 'wall_id' | 'u_mm' | 'v_mm' | 'x_mm' | 'y_mm'> {
  return p.surface === 'wall'
    ? { surface: 'wall', wall_id: p.wallId, u_mm: round(p.u), v_mm: round(p.v), x_mm: null, y_mm: null }
    : { surface: p.surface, wall_id: null, u_mm: null, v_mm: null, x_mm: round(p.x), y_mm: round(p.y) };
}

export function elementPlacement(e: Pick<ElementRow, 'surface' | 'wall_id' | 'u_mm' | 'v_mm' | 'x_mm' | 'y_mm'>): Placement | null {
  if (e.surface === 'wall') return e.wall_id && e.u_mm !== null && e.v_mm !== null ? { surface: 'wall', wallId: e.wall_id, u: e.u_mm, v: e.v_mm } : null;
  return e.x_mm !== null && e.y_mm !== null ? { surface: e.surface, x: e.x_mm, y: e.y_mm } : null;
}

function validation(userId: string) {
  return { origin: 'user_created', status: 'accepted', validated_by: userId, validated_at: new Date().toISOString() } as const;
}

export async function createElement(
  { db, userId }: RepoContext,
  input: { roomId: string; type: ElementType; placement: Placement; circuitId?: string | null },
): Promise<ElementRow> {
  const row: ElementRow = {
    ...baseFields(userId),
    ...validation(userId),
    ...placementFields(input.placement),
    id: newId(),
    room_id: input.roomId,
    circuit_id: input.circuitId ?? null,
    source_analysis_id: null,
    type: input.type,
    width_mm: null,
    height_mm: null,
    properties: {},
    confidence: null,
    notes: null,
  };
  await insertLocal(db, 'elements', row);
  return row;
}

export function moveElement({ db }: RepoContext, id: string, placement: Placement): Promise<void> {
  return updateLocal(db, 'elements', id, placementFields(placement));
}

export function updateElement({ db }: RepoContext, id: string, patch: Partial<ElementRow>): Promise<void> {
  const clean = { ...patch };
  if ('notes' in clean) clean.notes = optionalText(clean.notes);
  return updateLocal(db, 'elements', id, clean);
}

/** Recorridos que empiezan o acaban en un elemento (se desconectan antes de borrarlo). */
export async function routesLinkedTo(db: RepoContext['db'], elementId: string): Promise<RouteRow[]> {
  return db.routes.filter((r) => r.from_element_id === elementId || r.to_element_id === elementId).toArray();
}

/**
 * Borra un elemento. Primero desconecta los recorridos que lo usan (igual que hará el
 * servidor con ON DELETE SET NULL), para que ningún cambio pendiente apunte a él.
 */
export async function deleteElement(ctx: RepoContext, id: string): Promise<void> {
  const { db } = ctx;
  for (const route of await routesLinkedTo(db, id)) {
    const patch: Partial<RouteRow> = {};
    if (route.from_element_id === id) patch.from_element_id = null;
    if (route.to_element_id === id) patch.to_element_id = null;
    await updateLocal(db, 'routes', route.id, patch);
  }
  await deleteLocal(db, 'elements', id);
}

export async function createRoute(
  { db, userId }: RepoContext,
  input: {
    roomId: string;
    channelType: ChannelType;
    nominalDiameterMm: number | null;
    path: readonly PathPoint[];
    circuitId?: string | null;
    fromElementId?: string | null;
    toElementId?: string | null;
  },
): Promise<RouteRow> {
  if (input.path.length < 2) throw new Error('Un recorrido necesita al menos dos puntos.');
  const row: RouteRow = {
    ...baseFields(userId),
    ...validation(userId),
    id: newId(),
    room_id: input.roomId,
    circuit_id: input.circuitId ?? null,
    from_element_id: input.fromElementId ?? null,
    to_element_id: input.toElementId ?? null,
    source_analysis_id: null,
    channel_type: input.channelType,
    nominal_diameter_mm: input.nominalDiameterMm,
    path: input.path.map(roundPoint) as unknown as RouteRow['path'],
    notes: null,
  };
  await insertLocal(db, 'routes', row);
  return row;
}

function roundPoint(p: PathPoint): PathPoint {
  return p.surface === 'wall' ? { ...p, u: round(p.u), v: round(p.v) } : { ...p, x: round(p.x), y: round(p.y) };
}

export function routePath(route: Pick<RouteRow, 'path'>): PathPoint[] {
  return Array.isArray(route.path) ? (route.path as unknown as PathPoint[]) : [];
}

export function updateRoute({ db }: RepoContext, id: string, patch: Partial<Omit<RouteRow, 'path'>> & { path?: readonly PathPoint[] }): Promise<void> {
  const { path, ...rest } = patch;
  const clean: Partial<RouteRow> = { ...rest };
  if (path) {
    if (path.length < 2) throw new Error('Un recorrido necesita al menos dos puntos.');
    clean.path = path.map(roundPoint) as unknown as RouteRow['path'];
  }
  if ('notes' in clean) clean.notes = optionalText(clean.notes);
  return updateLocal(db, 'routes', id, clean);
}

export function deleteRoute({ db }: RepoContext, id: string): Promise<void> {
  return deleteLocal(db, 'routes', id);
}

/** Siguiente código libre C1, C2… dentro del proyecto. */
export function nextCircuitCode(existing: readonly string[]): string {
  const used = new Set(existing.map((c) => c.trim().toUpperCase()));
  let n = 1;
  while (used.has(`C${n}`)) n++;
  return `C${n}`;
}

export async function createCircuit(
  { db, userId }: RepoContext,
  input: { projectId: string; code?: string; description?: string | null; sectionMm2?: number | null },
): Promise<CircuitRow> {
  const siblings = await db.circuits.where('project_id').equals(input.projectId).toArray();
  const code = input.code?.trim() || nextCircuitCode(siblings.map((c) => c.code));
  if (siblings.some((c) => c.code.trim().toUpperCase() === code.toUpperCase())) throw new Error(`Ya existe un circuito ${code} en este proyecto.`);
  const row: CircuitRow = {
    ...baseFields(userId),
    id: newId(),
    project_id: input.projectId,
    code,
    description: optionalText(input.description),
    conductor_section_mm2: input.sectionMm2 ?? null,
    phase_conductors: 1,
    has_neutral: true,
    has_protective: true,
    breaker_rating_a: null,
    rcd_sensitivity_ma: null,
    design_current_a: null,
    notes: null,
  };
  await insertLocal(db, 'circuits', row);
  return row;
}

export function updateCircuit({ db }: RepoContext, id: string, patch: Partial<CircuitRow>): Promise<void> {
  const clean = { ...patch };
  if ('description' in clean) clean.description = optionalText(clean.description);
  if ('notes' in clean) clean.notes = optionalText(clean.notes);
  return updateLocal(db, 'circuits', id, clean);
}

/** Borra un circuito: los elementos y recorridos asignados quedan sin circuito. */
export async function deleteCircuit({ db }: RepoContext, id: string): Promise<void> {
  for (const e of await db.elements.where('circuit_id').equals(id).toArray()) await updateLocal(db, 'elements', e.id, { circuit_id: null });
  for (const r of await db.routes.where('circuit_id').equals(id).toArray()) await updateLocal(db, 'routes', r.id, { circuit_id: null });
  await deleteLocal(db, 'circuits', id);
}

/** Propuestas de la IA sobre una pared: entran como «proposed» y no cuentan hasta aceptarlas. */
export async function addProposals(
  { db, userId }: RepoContext,
  input: { roomId: string; wallId: string; analysisId: string; proposals: readonly Proposal[] },
): Promise<ElementRow[]> {
  const rows: ElementRow[] = input.proposals.map((p) => ({
    ...baseFields(userId),
    ...placementFields({ surface: 'wall', wallId: input.wallId, u: p.u, v: p.v }),
    id: newId(),
    room_id: input.roomId,
    circuit_id: null,
    source_analysis_id: input.analysisId,
    type: p.type,
    width_mm: null,
    height_mm: null,
    properties: {},
    origin: p.origin,
    status: 'proposed',
    confidence: Math.round(p.confidence * 1000) / 1000,
    validated_by: null,
    validated_at: null,
    notes: optionalText(p.note),
  }));
  await db.transaction('rw', db.elements, db.outbox, async () => {
    for (const row of rows) await insertLocal(db, 'elements', row);
  });
  return rows;
}

/** Campos para aceptar (firmado por el instalador) o rechazar una propuesta. */
export function reviewPatch(userId: string, status: 'accepted' | 'rejected' | 'proposed'): Pick<ElementRow, 'status' | 'validated_by' | 'validated_at'> {
  return status === 'accepted' ? { status, validated_by: userId, validated_at: new Date().toISOString() } : { status, validated_by: null, validated_at: null };
}

type DesignTable = Extract<SyncTable, 'elements' | 'routes'>;

/** Vuelve a crear una fila borrada (deshacer). Se envía como alta nueva con el mismo id. */
export async function restoreRow<T extends DesignTable>({ db }: RepoContext, table: T, row: RowByTable[T]): Promise<void> {
  await insertLocal(db, table, { ...row, version: UNSYNCED_VERSION } as RowByTable[T]);
}

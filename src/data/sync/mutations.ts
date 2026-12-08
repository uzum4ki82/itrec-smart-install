import { SERVER_FIELDS, type RowByTable, type SyncTable } from '@/data/model';
import type { LocalDb, OutboxEntry } from '@/data/local/db';

type Row = Record<string, unknown>;

/** Versión local de una fila que aún no existe en el servidor. */
export const UNSYNCED_VERSION = 0;

function now(): string {
  return new Date().toISOString();
}

function newEntry(table: SyncTable, rowId: string, op: OutboxEntry['op'], data: Row, baseVersion: number | null): OutboxEntry {
  return { table, rowId, op, data, baseVersion, state: 'pending', attempts: 0, error: null, createdAt: now() };
}

/** Quita los campos que asigna el servidor antes de enviar una fila nueva. */
export function insertPayload(row: Row): Row {
  return without(row, SERVER_FIELDS);
}

function without(row: Row, fields: readonly string[]): Row {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !fields.includes(key)));
}

/** Entradas de la cola para una fila que todavía se pueden fusionar (no están en vuelo). */
async function openEntries(db: LocalDb, table: SyncTable, rowId: string): Promise<OutboxEntry[]> {
  const entries = await db.outbox.where('[table+rowId]').equals([table, rowId]).sortBy('seq');
  return entries.filter((e) => e.state === 'pending');
}

/**
 * Crea una fila en el dispositivo y la deja en cola para el servidor.
 * El id lo genera el dispositivo, así los hijos pueden crearse sin conexión.
 */
export async function insertLocal<T extends SyncTable>(db: LocalDb, table: T, row: RowByTable[T]): Promise<void> {
  await db.transaction('rw', db.rows(table), db.outbox, async () => {
    await db.rows(table).add(row);
    await db.outbox.add(newEntry(table, row.id, 'insert', row as unknown as Row, null));
  });
}

/** Aplica un cambio parcial en el dispositivo y lo fusiona con los cambios pendientes de esa fila. */
export async function updateLocal<T extends SyncTable>(db: LocalDb, table: T, id: string, patch: Partial<RowByTable[T]>): Promise<void> {
  const changes = without(patch as Row, [...SERVER_FIELDS, 'id']);
  if (Object.keys(changes).length === 0) return;

  await db.transaction('rw', db.rows(table), db.outbox, async () => {
    const current = (await db.rows(table).get(id)) as Row | undefined;
    if (!current) throw new Error('El elemento ya no existe en este dispositivo.');
    await db.rows(table).put({ ...current, ...changes, updated_at: now() } as unknown as RowByTable[T]);

    const open = await openEntries(db, table, id);
    const last = open.at(-1);
    if (last?.op === 'delete') return;
    if (last && (last.op === 'insert' || last.op === 'update')) {
      await db.outbox.update(last.seq as number, { data: { ...last.data, ...changes } });
      return;
    }
    await db.outbox.add(newEntry(table, id, 'update', changes, current['version'] as number));
  });
}

export interface RemoteFile {
  readonly bucket: string;
  readonly path: string;
}

export interface Descendants {
  readonly table: SyncTable;
  readonly ids: readonly string[];
}

/**
 * Borra una fila en el dispositivo. Los hijos se borran localmente; en el servidor
 * los borra la cascada de la clave foránea. Si la fila nunca llegó al servidor,
 * simplemente se descartan sus cambios pendientes.
 */
export async function deleteLocal(
  db: LocalDb,
  table: SyncTable,
  id: string,
  descendants: readonly Descendants[] = [],
  /** Archivos en Storage que hay que borrar cuando el servidor confirme el borrado de la fila. */
  files: readonly RemoteFile[] = [],
): Promise<void> {
  const tables = [db.rows(table), db.outbox, db.files, ...descendants.map((d) => db.rows(d.table))];
  await db.transaction('rw', tables, async () => {
    const current = (await db.rows(table).get(id)) as Row | undefined;
    if (!current) return;

    const allIds = [id, ...descendants.flatMap((d) => d.ids)];
    const localFiles = await db.files.where('rowId').anyOf(allIds).toArray();
    await db.files.bulkDelete(localFiles.map((f) => f.path));
    // Solo se borran en el servidor los archivos que llegaron a subirse.
    const pendingUpload = new Set(localFiles.filter((f) => !f.uploaded).map((f) => f.path));
    const remoteFiles = files.filter((f) => !pendingUpload.has(f.path));

    for (const group of descendants) {
      await db.rows(group.table).bulkDelete([...group.ids]);
      for (const childId of group.ids) {
        const childOpen = await openEntries(db, group.table, childId);
        await db.outbox.bulkDelete(childOpen.map((e) => e.seq as number));
      }
    }
    await db.rows(table).delete(id);

    const all = await db.outbox.where('[table+rowId]').equals([table, id]).sortBy('seq');
    const neverSynced = all.some((e) => e.op === 'insert' && e.state !== 'inflight');
    const open = all.filter((e) => e.state !== 'inflight');
    await db.outbox.bulkDelete(open.map((e) => e.seq as number));
    if (!neverSynced) await db.outbox.add(newEntry(table, id, 'delete', remoteFiles.length ? { files: remoteFiles } : {}, current['version'] as number));
  });
}

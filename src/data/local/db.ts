import Dexie, { type Table } from 'dexie';
import type { RowByTable, SyncTable } from '@/data/model';

/** Cambio local pendiente de enviar al servidor (bandeja de salida). */
export interface OutboxEntry {
  seq?: number;
  table: SyncTable;
  rowId: string;
  op: 'insert' | 'update' | 'delete';
  /** insert: fila completa; update: solo los campos cambiados; delete: vacío. */
  data: Record<string, unknown>;
  /** Versión del servidor sobre la que se hizo el cambio (update y delete). */
  baseVersion: number | null;
  state: 'pending' | 'inflight' | 'failed';
  attempts: number;
  error: string | null;
  createdAt: string;
}

/** Cambio local que chocó con otro hecho en el servidor; el usuario decide. */
export interface ConflictRecord {
  id?: number;
  table: SyncTable;
  rowId: string;
  /** changed: el servidor tiene otra versión; deleted: la fila ya no existe en el servidor. */
  kind: 'changed' | 'deleted';
  /** Operación local que no se pudo aplicar. */
  op: 'update' | 'delete';
  localChanges: Record<string, unknown>;
  serverRow: Record<string, unknown> | null;
  detectedAt: string;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

/**
 * Base de datos local de un usuario. Cada usuario tiene la suya (el nombre incluye su id),
 * de modo que en un dispositivo compartido nunca se mezclan datos de dos cuentas.
 */
export class LocalDb extends Dexie {
  profiles!: Table<RowByTable['profiles'], string>;
  clients!: Table<RowByTable['clients'], string>;
  projects!: Table<RowByTable['projects'], string>;
  project_versions!: Table<RowByTable['project_versions'], string>;
  rooms!: Table<RowByTable['rooms'], string>;
  walls!: Table<RowByTable['walls'], string>;
  outbox!: Table<OutboxEntry, number>;
  conflicts!: Table<ConflictRecord, number>;
  meta!: Table<MetaRecord, string>;

  constructor(userId: string) {
    super(`itrec-smart-install-${userId}`);
    this.version(1).stores({
      profiles: 'id',
      clients: 'id, name, archived_at',
      projects: 'id, client_id, code, status, updated_at',
      project_versions: 'id, project_id',
      rooms: 'id, project_id',
      walls: 'id, room_id',
      outbox: '++seq, [table+rowId], table, state',
      conflicts: '++id, rowId',
      meta: 'key',
    });
  }

  rows<T extends SyncTable>(table: T): Table<RowByTable[T], string> {
    return this.table(table) as Table<RowByTable[T], string>;
  }
}

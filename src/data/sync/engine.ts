import { nextProjectCode } from '@/domain/projects/projectCode';
import { SYNC_TABLES, type SyncTable } from '@/data/model';
import type { LocalDb, OutboxEntry } from '@/data/local/db';
import type { RemoteGateway, WriteResult } from './gateway';
import { insertPayload } from './mutations';

type Row = Record<string, unknown>;

export type SyncPhase = 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncState {
  readonly phase: SyncPhase;
  readonly lastSyncAt: string | null;
  readonly message: string | null;
}

const MAX_CODE_RETRIES = 5;

/**
 * Sincronización de la base local con Supabase.
 * 1. Envía la bandeja de salida en orden (los padres antes que los hijos).
 * 2. Descarga el estado del servidor sin pisar filas con cambios pendientes.
 * Nunca sobrescribe en silencio un cambio de otro dispositivo: lo registra como conflicto.
 */
export class SyncEngine {
  private state: SyncState = { phase: 'idle', lastSyncAt: null, message: null };
  private readonly listeners = new Set<() => void>();
  private running: Promise<SyncState> | null = null;
  private again = false;

  constructor(
    private readonly db: LocalDb,
    private readonly remote: RemoteGateway,
  ) {}

  getState = (): SyncState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private set(next: Partial<SyncState>): void {
    this.state = { ...this.state, ...next };
    for (const listener of this.listeners) listener();
  }

  /** Lanza una sincronización; si ya hay una en curso, se repite al terminar. */
  sync(): Promise<SyncState> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      try {
        do {
          this.again = false;
          await this.runOnce();
        } while (this.again && this.state.phase === 'idle');
        return this.state;
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }

  private async runOnce(): Promise<void> {
    this.set({ phase: 'syncing' });
    try {
      await this.recoverInflight();
      const pushed = await this.push();
      if (pushed === 'retry') return;
      const pulled = await this.pull();
      if (pulled === 'retry') return;
      this.set({ phase: 'idle', lastSyncAt: new Date().toISOString(), message: null });
    } catch (cause) {
      this.set({ phase: 'error', message: cause instanceof Error ? cause.message : 'Error desconocido al sincronizar.' });
    }
  }

  /** Si la app se cerró con un envío a medias, ese envío vuelve a la cola. */
  private async recoverInflight(): Promise<void> {
    await this.db.outbox.where('state').equals('inflight').modify({ state: 'pending' });
  }

  private nextPending(): Promise<OutboxEntry | undefined> {
    return this.db.outbox.orderBy('seq').filter((e) => e.state === 'pending').first();
  }

  private async push(): Promise<'done' | 'retry'> {
    for (;;) {
      const entry = await this.nextPending();
      if (!entry) return 'done';
      const seq = entry.seq as number;
      await this.db.outbox.update(seq, { state: 'inflight' });
      const fresh = (await this.db.outbox.get(seq)) as OutboxEntry;
      const uploaded = fresh.op === 'insert' ? await this.uploadFiles(fresh) : ({ kind: 'ok', row: null } as const);
      const result = uploaded.kind === 'ok' ? await this.send(fresh) : uploaded;
      const outcome = await this.handle(fresh, result);
      if (outcome === 'retry') return 'retry';
    }
  }

  /** Sube los archivos de una fila nueva (fotos) antes de crear la fila que los referencia. */
  private async uploadFiles(entry: OutboxEntry): Promise<WriteResult> {
    const files = await this.db.files.where('rowId').equals(entry.rowId).filter((f) => !f.uploaded).toArray();
    for (const file of files) {
      const result = await this.remote.upload(file.bucket, file.path, file.blob, file.contentType);
      if (result.kind !== 'ok') return result;
      // El original ya está a salvo en el servidor: se libera espacio. La derivada se queda para ver la foto sin red.
      if (file.bucket === 'photos-original') await this.db.files.delete(file.path);
      else await this.db.files.update(file.path, { uploaded: true });
    }
    return { kind: 'ok', row: null };
  }

  /** Tras borrar una fila en el servidor, borra sus archivos (lo que falle queda huérfano pero privado). */
  private async removeFiles(entry: OutboxEntry): Promise<void> {
    const files = (entry.data['files'] as { bucket: string; path: string }[] | undefined) ?? [];
    const byBucket = new Map<string, string[]>();
    for (const f of files) byBucket.set(f.bucket, [...(byBucket.get(f.bucket) ?? []), f.path]);
    for (const [bucket, paths] of byBucket) await this.remote.removeFiles(bucket, paths);
  }

  private send(entry: OutboxEntry): Promise<WriteResult> {
    switch (entry.op) {
      case 'insert':
        return this.remote.insert(entry.table, insertPayload(entry.data));
      case 'update':
        return this.remote.update(entry.table, entry.rowId, entry.baseVersion ?? 0, entry.data);
      case 'delete':
        return this.remote.remove(entry.table, entry.rowId, entry.baseVersion ?? 0);
    }
  }

  private async handle(entry: OutboxEntry, result: WriteResult): Promise<'next' | 'retry'> {
    const seq = entry.seq as number;
    switch (result.kind) {
      case 'ok':
        await this.applyServerRow(entry, result.row);
        if (entry.op === 'delete') await this.removeFiles(entry);
        return 'next';
      case 'retry':
        await this.db.outbox.update(seq, { state: 'pending', attempts: entry.attempts + 1, error: result.message });
        this.set({ phase: 'offline', message: 'Sin conexión con el servidor. Los cambios se guardan en este dispositivo.' });
        return 'retry';
      case 'conflict':
        return this.resolveConflict(entry);
      case 'error':
        return this.handleError(entry, result.code, result.message);
    }
  }

  /** Guarda la respuesta del servidor y reaplica encima los cambios locales posteriores. */
  private async applyServerRow(entry: OutboxEntry, serverRow: Row | null): Promise<void> {
    const table = this.db.rows(entry.table);
    await this.db.transaction('rw', table, this.db.outbox, async () => {
      await this.db.outbox.delete(entry.seq as number);
      if (!serverRow) return;
      const later = await this.db.outbox.where('[table+rowId]').equals([entry.table, entry.rowId]).sortBy('seq');
      const version = serverRow['version'];
      for (const next of later) {
        if (typeof version === 'number' && next.op !== 'insert') await this.db.outbox.update(next.seq as number, { baseVersion: version });
      }
      const local = await table.get(entry.rowId);
      if (!local) return; // se borró en el dispositivo mientras se enviaba
      const merged = later.reduce<Row>((acc, next) => (next.op === 'update' ? { ...acc, ...next.data } : acc), serverRow);
      await table.put(merged as never);
    });
  }

  private async resolveConflict(entry: OutboxEntry): Promise<'next' | 'retry'> {
    const server = await this.remote.fetchOne(entry.table, entry.rowId);
    if (server.kind === 'retry') {
      await this.db.outbox.update(entry.seq as number, { state: 'pending', error: server.message });
      this.set({ phase: 'offline', message: 'Sin conexión con el servidor.' });
      return 'retry';
    }
    if (server.kind === 'error') return this.handleError(entry, server.code, server.message);

    const serverRow = server.value;
    if (entry.op === 'delete' && !serverRow) {
      await this.db.outbox.delete(entry.seq as number); // ya estaba borrado: objetivo cumplido
      return 'next';
    }

    const table = this.db.rows(entry.table);
    await this.db.transaction('rw', table, this.db.outbox, this.db.conflicts, async () => {
      const all = await this.db.outbox.where('[table+rowId]').equals([entry.table, entry.rowId]).toArray();
      const localChanges = all.reduce<Row>((acc, e) => (e.op === 'update' ? { ...acc, ...e.data } : acc), {});
      await this.db.outbox.bulkDelete(all.map((e) => e.seq as number));
      await this.db.conflicts.add({
        table: entry.table,
        rowId: entry.rowId,
        kind: serverRow ? 'changed' : 'deleted',
        op: entry.op === 'delete' ? 'delete' : 'update',
        localChanges,
        serverRow,
        detectedAt: new Date().toISOString(),
      });
      if (serverRow) await table.put(serverRow as never);
      else await table.delete(entry.rowId);
    });
    return 'next';
  }

  private async handleError(entry: OutboxEntry, code: string, message: string): Promise<'next' | 'retry'> {
    const seq = entry.seq as number;
    if (entry.op === 'insert' && code === '23505') {
      // El envío anterior llegó pero se perdió la respuesta: la fila ya existe.
      if (/_pkey/.test(message)) {
        const server = await this.remote.fetchOne(entry.table, entry.rowId);
        if (server.kind === 'ok' && server.value) {
          await this.applyServerRow(entry, server.value);
          return 'next';
        }
      }
      if (entry.table === 'projects' && /projects_owner_id_code_key/.test(message) && entry.attempts < MAX_CODE_RETRIES) {
        return this.renumberProject(entry);
      }
    }
    await this.db.outbox.update(seq, { state: 'failed', attempts: entry.attempts + 1, error: syncErrorMessage(code, message) });
    return 'next';
  }

  /** Otro dispositivo usó el mismo código de proyecto: se asigna el siguiente libre. */
  private async renumberProject(entry: OutboxEntry): Promise<'next' | 'retry'> {
    const remote = await this.remote.fetchAll('projects');
    if (remote.kind !== 'ok') {
      await this.db.outbox.update(entry.seq as number, { state: 'pending' });
      return remote.kind === 'retry' ? 'retry' : 'next';
    }
    const local = await this.db.projects.toArray();
    const codes = [...remote.value.map((r) => String(r['code'])), ...local.filter((p) => p.id !== entry.rowId).map((p) => p.code)];
    const year = Number(String(entry.data['code']).slice(0, 4)) || new Date().getFullYear();
    const code = nextProjectCode(codes, year);
    await this.db.transaction('rw', this.db.projects, this.db.outbox, async () => {
      await this.db.projects.update(entry.rowId, { code });
      await this.db.outbox.update(entry.seq as number, { state: 'pending', attempts: entry.attempts + 1, data: { ...entry.data, code } });
    });
    return 'next';
  }

  /** Descarga el estado del servidor. Las filas con cambios pendientes se conservan tal cual. */
  private async pull(): Promise<'done' | 'retry'> {
    for (const tableName of SYNC_TABLES) {
      const result = await this.remote.fetchAll(tableName);
      if (result.kind === 'retry') {
        this.set({ phase: 'offline', message: 'Sin conexión con el servidor.' });
        return 'retry';
      }
      if (result.kind === 'error') throw new Error(syncErrorMessage(result.code, result.message));
      await this.replaceTable(tableName, result.value);
    }
    return 'done';
  }

  private async replaceTable(tableName: SyncTable, serverRows: Row[]): Promise<void> {
    const table = this.db.rows(tableName);
    await this.db.transaction('rw', table, this.db.outbox, async () => {
      const pending = new Set((await this.db.outbox.where('table').equals(tableName).toArray()).map((e) => e.rowId));
      const serverIds = new Set(serverRows.map((r) => String(r['id'])));
      const localIds = (await table.toCollection().primaryKeys()) as string[];
      const stale = localIds.filter((id) => !serverIds.has(id) && !pending.has(id));
      await table.bulkDelete(stale);
      await table.bulkPut(serverRows.filter((r) => !pending.has(String(r['id']))) as never[]);
    });
  }
}

/** Mensajes en español para rechazos definitivos del servidor. */
export function syncErrorMessage(code: string, message: string): string {
  if (code === '42501' || /row-level security/i.test(message)) return 'El servidor no permite este cambio con tu usuario.';
  if (code === '23503') return 'Este cambio depende de un elemento que ya no existe o está en uso.';
  if (code === '23505') return 'Ya existe un elemento con ese dato único (por ejemplo, el código de proyecto).';
  if (code === '23514' || code === '23502' || code === '22P02') return 'El servidor rechazó un dato no válido.';
  return `El servidor rechazó el cambio (${code || 'sin código'}).`;
}

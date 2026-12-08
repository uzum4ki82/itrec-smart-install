import type { SyncTable } from '@/data/model';
import type { ReadResult, RemoteGateway, WriteResult } from './gateway';

type Row = Record<string, unknown>;

/**
 * Servidor en memoria con el mismo contrato que Supabase para las pruebas:
 * versión optimista, código de proyecto único y claves foráneas básicas.
 */
export class MemoryGateway implements RemoteGateway {
  readonly tables = new Map<SyncTable, Map<string, Row>>();
  offline = false;
  readonly files = new Map<string, Blob>();
  calls = 0;

  constructor(private readonly ownerId = 'user-1') {}

  table(name: SyncTable): Map<string, Row> {
    let t = this.tables.get(name);
    if (!t) this.tables.set(name, (t = new Map()));
    return t;
  }

  /** Simula un cambio hecho desde otro dispositivo. */
  serverEdit(name: SyncTable, id: string, patch: Row): void {
    const row = this.table(name).get(id);
    if (!row) throw new Error('no existe');
    this.table(name).set(id, { ...row, ...patch, version: (row['version'] as number) + 1 });
  }

  private parentOk(name: SyncTable, row: Row): boolean {
    const refs: Partial<Record<SyncTable, [string, SyncTable]>> = {
      rooms: ['project_id', 'projects'],
      photos: ['wall_id', 'walls'],
      measurements: ['wall_id', 'walls'],
      walls: ['room_id', 'rooms'],
      project_versions: ['project_id', 'projects'],
      projects: ['client_id', 'clients'],
      circuits: ['project_id', 'projects'],
      elements: ['room_id', 'rooms'],
      routes: ['room_id', 'rooms'],
      materials: ['supplier_id', 'suppliers'],
      estimates: ['project_id', 'projects'],
      estimate_items: ['estimate_id', 'estimates'],
    };
    const ref = refs[name];
    if (!ref) return true;
    const value = row[ref[0]];
    return value === null || value === undefined || this.table(ref[1]).has(String(value));
  }

  async insert(name: SyncTable, row: Row): Promise<WriteResult> {
    this.calls++;
    if (this.offline) return { kind: 'retry', message: 'Failed to fetch' };
    const id = String(row['id']);
    if (this.table(name).has(id)) return { kind: 'error', code: '23505', message: `duplicate key value violates unique constraint "${name}_pkey"` };
    if (name === 'projects' && [...this.table(name).values()].some((r) => r['code'] === row['code'])) {
      return { kind: 'error', code: '23505', message: 'duplicate key value violates unique constraint "projects_owner_id_code_key"' };
    }
    if (!this.parentOk(name, row)) return { kind: 'error', code: '23503', message: 'violates foreign key constraint' };
    const stored = { ...row, owner_id: this.ownerId, version: 1, created_at: 't', updated_at: 't' };
    this.table(name).set(id, stored);
    return { kind: 'ok', row: { ...stored } };
  }

  async update(name: SyncTable, id: string, baseVersion: number, patch: Row): Promise<WriteResult> {
    this.calls++;
    if (this.offline) return { kind: 'retry', message: 'Failed to fetch' };
    const row = this.table(name).get(id);
    if (!row || row['version'] !== baseVersion) return { kind: 'conflict' };
    const next = { ...row, ...patch, version: baseVersion + 1 };
    this.table(name).set(id, next);
    return { kind: 'ok', row: { ...next } };
  }

  async remove(name: SyncTable, id: string, baseVersion: number): Promise<WriteResult> {
    this.calls++;
    if (this.offline) return { kind: 'retry', message: 'Failed to fetch' };
    const row = this.table(name).get(id);
    if (!row || row['version'] !== baseVersion) return { kind: 'conflict' };
    this.table(name).delete(id);
    this.cascade(name, id);
    return { kind: 'ok', row: null };
  }

  private cascade(name: SyncTable, id: string): void {
    const children: Partial<Record<SyncTable, [SyncTable, string][]>> = {
      projects: [['rooms', 'project_id'], ['project_versions', 'project_id'], ['circuits', 'project_id'], ['estimates', 'project_id']],
      estimates: [['estimate_items', 'estimate_id']],
      rooms: [['walls', 'room_id'], ['elements', 'room_id'], ['routes', 'room_id']],
      walls: [['photos', 'wall_id'], ['measurements', 'wall_id'], ['elements', 'wall_id']],
      photos: [['measurements', 'photo_id']],
    };
    for (const [child, fk] of children[name] ?? []) {
      for (const [cid, row] of [...this.table(child)]) {
        if (row[fk] === id) {
          this.table(child).delete(cid);
          this.cascade(child, cid);
        }
      }
    }
  }

  async upload(bucket: string, path: string, blob: Blob): Promise<WriteResult> {
    if (this.offline) return { kind: 'retry', message: 'Failed to fetch' };
    if (!path.startsWith(`${this.ownerId}/`)) return { kind: 'error', code: '403', message: 'new row violates row-level security policy' };
    this.files.set(`${bucket}/${path}`, blob);
    return { kind: 'ok', row: null };
  }

  async download(bucket: string, path: string): Promise<ReadResult<Blob>> {
    if (this.offline) return { kind: 'retry', message: 'Failed to fetch' };
    const blob = this.files.get(`${bucket}/${path}`);
    return blob ? { kind: 'ok', value: blob } : { kind: 'error', code: '404', message: 'Object not found' };
  }

  async removeFiles(bucket: string, paths: readonly string[]): Promise<WriteResult> {
    if (this.offline) return { kind: 'retry', message: 'Failed to fetch' };
    for (const p of paths) this.files.delete(`${bucket}/${p}`);
    return { kind: 'ok', row: null };
  }

  async fetchAll(name: SyncTable): Promise<ReadResult<Row[]>> {
    if (this.offline) return { kind: 'retry', message: 'Failed to fetch' };
    return { kind: 'ok', value: [...this.table(name).values()].map((r) => ({ ...r })) };
  }

  async fetchOne(name: SyncTable, id: string): Promise<ReadResult<Row | null>> {
    if (this.offline) return { kind: 'retry', message: 'Failed to fetch' };
    const row = this.table(name).get(id);
    return { kind: 'ok', value: row ? { ...row } : null };
  }
}

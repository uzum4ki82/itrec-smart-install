import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type { SyncTable } from '@/data/model';
import type { ReadResult, RemoteGateway, WriteResult } from '@/data/sync/gateway';
import type { Database } from './database.types';

type Row = Record<string, unknown>;
const PAGE = 1000;

/** Errores de red o de servidor que merecen reintento. */
function isTransient(error: PostgrestError | null, status: number): boolean {
  if (status === 0 || status >= 500 || status === 401 || status === 408 || status === 429) return true;
  return !error?.code && /fetch|network|failed to fetch|load failed/i.test(error?.message ?? '');
}

function classify(error: PostgrestError, status: number): WriteResult {
  if (isTransient(error, status)) return { kind: 'retry', message: error.message };
  return { kind: 'error', code: error.code || String(status), message: error.message };
}

/** Implementación de RemoteGateway sobre Supabase (PostgREST). RLS limita todo al usuario. */
export function createSupabaseGateway(supabase: SupabaseClient<Database>): RemoteGateway {
  // La sincronización es genérica por tabla; el tipado fuerte está en los repositorios.
  const from = (table: SyncTable) => (supabase as unknown as SupabaseClient).from(table);

  async function guard<T>(run: () => Promise<T>, fallback: (message: string) => T): Promise<T> {
    try {
      return await run();
    } catch (cause) {
      return fallback(cause instanceof Error ? cause.message : 'Error de red');
    }
  }

  return {
    insert: (table, row) =>
      guard<WriteResult>(async () => {
        const { data, error, status } = await from(table).insert(row).select();
        if (error) return classify(error, status);
        return { kind: 'ok', row: (data as Row[])[0] ?? null };
      }, (message) => ({ kind: 'retry', message })),

    update: (table, id, baseVersion, patch) =>
      guard<WriteResult>(async () => {
        const { data, error, status } = await from(table).update(patch).eq('id', id).eq('version', baseVersion).select();
        if (error) return classify(error, status);
        const row = (data as Row[])[0];
        return row ? { kind: 'ok', row } : { kind: 'conflict' };
      }, (message) => ({ kind: 'retry', message })),

    remove: (table, id, baseVersion) =>
      guard<WriteResult>(async () => {
        const { data, error, status } = await from(table).delete().eq('id', id).eq('version', baseVersion).select('id');
        if (error) return classify(error, status);
        return (data as Row[]).length > 0 ? { kind: 'ok', row: null } : { kind: 'conflict' };
      }, (message) => ({ kind: 'retry', message })),

    fetchAll: (table) =>
      guard<ReadResult<Row[]>>(async () => {
        const rows: Row[] = [];
        for (let offset = 0; ; offset += PAGE) {
          const { data, error, status } = await from(table).select('*').order('id').range(offset, offset + PAGE - 1);
          if (error) {
            return isTransient(error, status) ? { kind: 'retry', message: error.message } : { kind: 'error', code: error.code, message: error.message };
          }
          rows.push(...(data as Row[]));
          if ((data as Row[]).length < PAGE) return { kind: 'ok', value: rows };
        }
      }, (message) => ({ kind: 'retry', message })),

    fetchOne: (table, id) =>
      guard<ReadResult<Row | null>>(async () => {
        const { data, error, status } = await from(table).select('*').eq('id', id);
        if (error) {
          return isTransient(error, status) ? { kind: 'retry', message: error.message } : { kind: 'error', code: error.code, message: error.message };
        }
        return { kind: 'ok', value: (data as Row[])[0] ?? null };
      }, (message) => ({ kind: 'retry', message })),

    upload: (bucket, path, blob, contentType) =>
      guard<WriteResult>(async () => {
        const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType, upsert: false });
        if (!error) return { kind: 'ok', row: null };
        const status = Number((error as { statusCode?: string | number }).statusCode ?? 0);
        if (status === 409 || /already exists|duplicate/i.test(error.message)) return { kind: 'ok', row: null };
        if (status === 0 || status >= 500 || status === 401 || status === 429) return { kind: 'retry', message: error.message };
        return { kind: 'error', code: String(status || 'storage'), message: error.message };
      }, (message) => ({ kind: 'retry', message })),

    download: (bucket, path) =>
      guard<ReadResult<Blob>>(async () => {
        const { data, error } = await supabase.storage.from(bucket).download(path);
        if (error || !data) return { kind: 'retry', message: error?.message ?? 'Sin datos' };
        return { kind: 'ok', value: data };
      }, (message) => ({ kind: 'retry', message })),

    removeFiles: (bucket, paths) =>
      guard<WriteResult>(async () => {
        const { error } = await supabase.storage.from(bucket).remove([...paths]);
        return error ? { kind: 'retry', message: error.message } : { kind: 'ok', row: null };
      }, (message) => ({ kind: 'retry', message })),
  };
}

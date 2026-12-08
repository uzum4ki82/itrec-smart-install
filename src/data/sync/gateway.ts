import type { SyncTable } from '@/data/model';

type Row = Record<string, unknown>;

/** Resultado de una escritura remota, sin excepciones: la cola decide qué hacer. */
export type WriteResult =
  | { readonly kind: 'ok'; readonly row: Row | null }
  /** La fila cambió o desapareció en el servidor desde la versión base. */
  | { readonly kind: 'conflict' }
  /** Sin red o servidor no disponible: se reintenta más tarde. */
  | { readonly kind: 'retry'; readonly message: string }
  /** Rechazo definitivo (validación, permisos, restricción). */
  | { readonly kind: 'error'; readonly code: string; readonly message: string };

export type ReadResult<T> = { readonly kind: 'ok'; readonly value: T } | { readonly kind: 'retry'; readonly message: string } | { readonly kind: 'error'; readonly code: string; readonly message: string };

/**
 * Acceso remoto que usa la sincronización. Se implementa con Supabase en producción
 * y con una versión en memoria en las pruebas.
 */
export interface RemoteGateway {
  insert(table: SyncTable, row: Row): Promise<WriteResult>;
  /** Actualiza solo si la versión del servidor coincide con baseVersion. */
  update(table: SyncTable, id: string, baseVersion: number, patch: Row): Promise<WriteResult>;
  /** Borra solo si la versión del servidor coincide con baseVersion. */
  remove(table: SyncTable, id: string, baseVersion: number): Promise<WriteResult>;
  fetchAll(table: SyncTable): Promise<ReadResult<Row[]>>;
  fetchOne(table: SyncTable, id: string): Promise<ReadResult<Row | null>>;
  /** Sube un archivo privado. Si ya existe en esa ruta se considera subido (reintento). */
  upload(bucket: string, path: string, blob: Blob, contentType: string): Promise<WriteResult>;
  download(bucket: string, path: string): Promise<ReadResult<Blob>>;
  removeFiles(bucket: string, paths: readonly string[]): Promise<WriteResult>;
}

import type { LocalDb } from '@/data/local/db';
import { UNSYNCED_VERSION } from '@/data/sync/mutations';

/** Contexto de escritura: base local del usuario y su id (propietario de las filas). */
export interface RepoContext {
  readonly db: LocalDb;
  readonly userId: string;
}

export function newId(): string {
  return crypto.randomUUID();
}

/** Campos comunes de una fila creada en el dispositivo. */
export function baseFields(userId: string) {
  const now = new Date().toISOString();
  return { owner_id: userId, created_at: now, updated_at: now, version: UNSYNCED_VERSION } as const;
}

/** Texto opcional: cadena vacía o solo espacios se guarda como null. */
export function optionalText(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

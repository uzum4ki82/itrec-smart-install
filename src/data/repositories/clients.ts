import type { ClientRow } from '@/data/model';
import { insertLocal, updateLocal } from '@/data/sync/mutations';
import { baseFields, newId, optionalText, type RepoContext } from './common';

export interface ClientInput {
  readonly name: string;
  readonly nif?: string | null;
  readonly phone?: string | null;
  readonly email?: string | null;
  readonly address?: string | null;
  readonly notes?: string | null;
}

export async function createClient({ db, userId }: RepoContext, input: ClientInput): Promise<ClientRow> {
  const row: ClientRow = {
    ...baseFields(userId),
    id: newId(),
    name: input.name.trim(),
    nif: optionalText(input.nif),
    phone: optionalText(input.phone),
    email: optionalText(input.email),
    address: optionalText(input.address),
    notes: optionalText(input.notes),
    archived_at: null,
  };
  await insertLocal(db, 'clients', row);
  return row;
}

export function updateClient({ db }: RepoContext, id: string, patch: Partial<ClientRow>): Promise<void> {
  return updateLocal(db, 'clients', id, patch);
}

/** Los clientes no se borran (pueden tener proyectos y presupuestos): se archivan. */
export function setClientArchived(ctx: RepoContext, id: string, archived: boolean): Promise<void> {
  return updateClient(ctx, id, { archived_at: archived ? new Date().toISOString() : null });
}

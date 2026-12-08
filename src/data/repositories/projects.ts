import { nextProjectCode } from '@/domain/projects/projectCode';
import type { InstallationType, ProjectRow } from '@/data/model';
import { insertLocal, updateLocal } from '@/data/sync/mutations';
import { baseFields, newId, optionalText, type RepoContext } from './common';

export interface ProjectInput {
  readonly title: string;
  readonly code?: string | null;
  readonly clientId: string | null;
  readonly installationType: InstallationType;
  readonly siteAddress?: string | null;
  readonly notes?: string | null;
}

export async function suggestProjectCode({ db }: RepoContext, year = new Date().getFullYear()): Promise<string> {
  const codes = (await db.projects.toArray()).map((p) => p.code);
  return nextProjectCode(codes, year);
}

export async function createProject(ctx: RepoContext, input: ProjectInput): Promise<ProjectRow> {
  const code = optionalText(input.code) ?? (await suggestProjectCode(ctx));
  const row: ProjectRow = {
    ...baseFields(ctx.userId),
    id: newId(),
    client_id: input.clientId,
    code,
    title: input.title.trim(),
    status: 'draft',
    installation_type: input.installationType,
    site_address: optionalText(input.siteAddress),
    notes: optionalText(input.notes),
    archived_at: null,
  };
  await insertLocal(ctx.db, 'projects', row);
  return row;
}

export function updateProject({ db }: RepoContext, id: string, patch: Partial<ProjectRow>): Promise<void> {
  return updateLocal(db, 'projects', id, patch);
}

/** Los proyectos no se borran en el MVP: se archivan y se pueden recuperar. */
export function setProjectArchived(ctx: RepoContext, id: string, archived: boolean): Promise<void> {
  return updateProject(ctx, id, { archived_at: archived ? new Date().toISOString() : null });
}

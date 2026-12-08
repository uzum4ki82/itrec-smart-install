import type { ProfileRow } from '@/data/model';
import { updateLocal } from '@/data/sync/mutations';
import type { RepoContext } from './common';

/** El perfil lo crea el servidor al dar de alta al usuario; aquí solo se edita. */
export function updateProfile({ db, userId }: RepoContext, patch: Partial<ProfileRow>): Promise<void> {
  return updateLocal(db, 'profiles', userId, patch);
}

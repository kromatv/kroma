import type { AccountPatch, User } from '@kromatv/client/accounts';

export type ProfileDraft = Pick<User, 'username' | 'email'>;

/** What of `typed` the server has to save over `kept`: only the fields that
 *  changed, or `null` when nothing did or one of them is empty. */
export function profileChanges(kept: ProfileDraft, typed: ProfileDraft): AccountPatch | null {
  const username = typed.username.trim();
  const email = typed.email.trim();
  if (username === '' || email === '') {
    return null;
  }
  const patch: AccountPatch = {
    ...(username !== kept.username && { username }),
    ...(email !== kept.email && { email }),
  };
  return Object.keys(patch).length > 0 ? patch : null;
}

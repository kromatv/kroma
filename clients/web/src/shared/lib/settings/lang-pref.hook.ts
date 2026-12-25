import type { LangPatch, LangPrefs } from '@kromatv/core/react';
import { useLangPrefs as useSharedLangPrefs } from '@kromatv/core/react';
import { useAuth } from '#web/shared/lib/providers/auth';

export type { LangPrefs } from '@kromatv/core/react';

/** Read + write the account's playback language preferences. */
export function useLangPrefs(): LangPrefs {
  const { user, client, updateUser } = useAuth();
  const updateAccount = (patch: LangPatch) => client.accounts.update(patch);
  return useSharedLangPrefs({ user, updateUser, updateAccount });
}

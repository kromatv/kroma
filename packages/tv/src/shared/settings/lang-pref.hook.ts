import type { LangPatch, LangPrefs } from '@kromatv/core/react';
import { useLangPrefs as useSharedLangPrefs } from '@kromatv/core/react';
import { useAuth } from '#tv/shared/providers/auth';
import { useClient } from '#tv/shared/navigation/router';

export type { LangPrefs } from '@kromatv/core/react';
export { prefValue } from '@kromatv/core/react';

export function useLangPrefs(): LangPrefs {
  const { user, updateUser } = useAuth();
  const client = useClient();
  const updateAccount = (patch: LangPatch) => client.accounts.update(patch);
  return useSharedLangPrefs({ user, updateUser, updateAccount });
}

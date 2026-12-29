import type { LangPatch, LangPrefs } from '@kromatv/core/react';
import { useLangPrefs as useSharedLangPrefs } from '@kromatv/core/react';
import { useQueryClient } from '@tanstack/react-query';
import { useClient, useSession } from '#mobile/lib/session';
import { sendPreferences } from '#mobile/lib/unsent-preferences';

export type { LangPrefs } from '@kromatv/core/react';

/** The languages the account plays in, which stay as picked on this phone while
 *  the server cannot be told. */
export function useLangPrefs(): LangPrefs {
  const { user, setUser } = useSession();
  const client = useClient();
  const queryClient = useQueryClient();
  const updateUser = (patch: LangPatch) => {
    if (user) {
      setUser({ ...user, ...patch });
    }
  };
  const updateAccount = (patch: LangPatch) => sendPreferences(client, queryClient, patch);
  return useSharedLangPrefs({ user, updateUser, updateAccount });
}

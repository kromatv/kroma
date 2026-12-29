import type { KromaClient } from '@kromatv/client';
import { TimeFormat } from '@kromatv/client/accounts';
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { z } from 'zod';
import { isUnreachable } from './offline/reach';

const Preferences = z.object({
  audioLanguage: z.string().nullish(),
  subtitleLanguage: z.string().nullish(),
  timeFormat: TimeFormat.nullish(),
});
type Preferences = z.infer<typeof Preferences>;

/** The key the preferences an account has not been sent are kept under. */
export const UNSENT_PREFERENCES: QueryKey = ['unsentLanguages'];

/** The languages and the time format picked on this phone that the account does
 *  not know of yet, null when it knows them all. */
export function unsentPreferences(queryClient: QueryClient): Preferences | null {
  const kept = Preferences.safeParse(queryClient.getQueryData(UNSENT_PREFERENCES));
  return kept.success && Object.keys(kept.data).length > 0 ? kept.data : null;
}

/** Sends the account `picked` and every preference it could not be sent before.
 *  They are kept on the phone until the server answers, even to refuse them. */
export async function sendPreferences(
  client: KromaClient,
  queryClient: QueryClient,
  picked: Preferences = {},
): Promise<void> {
  const unsent = { ...unsentPreferences(queryClient), ...picked };
  const kept = queryClient.setQueryData(UNSENT_PREFERENCES, unsent);
  const answered = () => {
    if (queryClient.getQueryData(UNSENT_PREFERENCES) === kept) {
      queryClient.setQueryData(UNSENT_PREFERENCES, {});
    }
  };
  await client.accounts.update(unsent).then(answered, (error: unknown) => {
    if (!isUnreachable(error)) {
      answered();
    }
  });
}

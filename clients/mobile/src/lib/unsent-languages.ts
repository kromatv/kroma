import type { KromaClient } from '@kromatv/client';
import type { LangPatch } from '@kromatv/core/react';
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import { z } from 'zod';
import { isUnreachable } from './offline/reach';

const Languages = z.object({
  audioLanguage: z.string().nullish(),
  subtitleLanguage: z.string().nullish(),
});

/** The key the languages an account has not been sent are kept under. */
export const UNSENT_LANGUAGES: QueryKey = ['unsentLanguages'];

/** The playback languages picked on this phone that the account does not know
 *  of yet, null when it knows them all. */
export function unsentLanguages(queryClient: QueryClient): LangPatch | null {
  const kept = Languages.safeParse(queryClient.getQueryData(UNSENT_LANGUAGES));
  return kept.success && Object.keys(kept.data).length > 0 ? kept.data : null;
}

/** Sends the account `picked` and every language it could not be sent before.
 *  They are kept on the phone until the server answers, even to refuse them. */
export async function sendLanguages(
  client: KromaClient,
  queryClient: QueryClient,
  picked: LangPatch = {},
): Promise<void> {
  const unsent = { ...unsentLanguages(queryClient), ...picked };
  const kept = queryClient.setQueryData(UNSENT_LANGUAGES, unsent);
  const answered = () => {
    if (queryClient.getQueryData(UNSENT_LANGUAGES) === kept) {
      queryClient.setQueryData(UNSENT_LANGUAGES, {});
    }
  };
  await client.accounts.update(unsent).then(answered, (error: unknown) => {
    if (!isUnreachable(error)) {
      answered();
    }
  });
}

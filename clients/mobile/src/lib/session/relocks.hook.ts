import { useMemo } from 'react';
import type { MobileAccount } from '#mobile/lib/storage';
import type { RequestClient } from './request-client.hook';

/** The relocks on their way to a server, which an exchange of the same
 *  credential must not overtake. */
export interface Relocks {
  /** Has the server ask the PIN of `account` again at its next exchange. */
  relock: (account: MobileAccount) => Promise<void>;
  /** Settles once every relock of `accessToken` sent so far has. */
  settled: (accessToken: string) => Promise<unknown> | undefined;
}

export function useRelocks(requestClient: RequestClient): Relocks {
  return useMemo(() => {
    const underway = new Map<string, Promise<unknown>>();
    const settled = (accessToken: string) => underway.get(accessToken);
    return {
      settled,
      relock: ({ serverUrl, accessToken }) => {
        const relocked = requestClient(serverUrl).accounts.relock(accessToken);
        underway.set(accessToken, Promise.allSettled([settled(accessToken), relocked]));
        return relocked;
      },
    };
  }, [requestClient]);
}

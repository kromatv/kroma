import type { KromaClient } from '@kromatv/client';
import { useCallback, useEffect } from 'react';
import type { CastHeld } from './use-cast-held.hook';
import { drivenBase } from './cast-position';

/** Fetches the account's televisions for a session, and answers what fetches
 *  them again. A fetch that fails leaves the list as it was. */
export function useCastRoster(
  client: KromaClient | null,
  { set, latest }: Pick<CastHeld, 'set' | 'latest'>,
): () => void {
  const refresh = useCallback(() => {
    client?.cast
      .receivers()
      .then((rows) => {
        set.receivers(rows);
        set.base((was) => drivenBase(rows, latest.current.activeId, was));
      })
      .catch(() => undefined);
  }, [client, set, latest]);
  useEffect(refresh, [refresh]);
  return refresh;
}

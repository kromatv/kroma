import type { KromaClient } from '@kromatv/client';
import { refreshPositions } from '@kromatv/client/query';
import { useForeground } from '@kromatv/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';

const AWAY_MS = 30_000;

/** Asks the server at `client` again for the positions of the account when the
 *  app comes back to the screen after a while: a TV may have played on
 *  meanwhile. Answers the same, for the moment a title is known to have moved. */
export function usePositionsRefresh(client: Pick<KromaClient, 'baseUrl'> | null): () => void {
  const queryClient = useQueryClient();
  const inFront = useForeground();
  const leftAt = useRef<number | null>(null);
  const baseUrl = client?.baseUrl ?? null;
  const refresh = useCallback(() => {
    if (baseUrl !== null) {
      void refreshPositions(queryClient, baseUrl);
    }
  }, [queryClient, baseUrl]);
  useEffect(() => {
    if (!inFront) {
      leftAt.current = Date.now();
      return;
    }
    if (leftAt.current !== null && Date.now() - leftAt.current >= AWAY_MS) {
      refresh();
    }
    leftAt.current = null;
  }, [inFront, refresh]);
  return refresh;
}

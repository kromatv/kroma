import type { QueryClient as Kroma } from '@kromatv/client/query';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useOnScreen } from './on-screen.hook';

const MINUTE_MS = 60_000;
const RENEW_BEARER_MS = 55 * MINUTE_MS;

function renewBearer(client: Kroma): void {
  if (client.session.bearerAge() > RENEW_BEARER_MS) {
    client.setAuthToken(undefined);
    void client.refreshSession();
  }
}

/** Readies the app for a person who comes back to it after a minute or more. A
 *  bearer about to run out is renewed once, ahead of the requests that would
 *  each be refused, and what is on the screen is read again. */
export function useBackOnScreen(client: Kroma | null): void {
  const queryClient = useQueryClient();
  const onScreen = useOnScreen();
  const leftAt = useRef<number | null>(null);

  useEffect(() => {
    if (!onScreen) {
      leftAt.current = Date.now();
      return;
    }
    const isBack = leftAt.current !== null && Date.now() - leftAt.current >= MINUTE_MS;
    leftAt.current = null;
    if (client && isBack) {
      renewBearer(client);
      void queryClient.refetchQueries({ type: 'active', stale: true });
    }
  }, [client, queryClient, onScreen]);
}

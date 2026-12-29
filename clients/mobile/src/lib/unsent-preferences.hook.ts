import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent } from 'react';
import { useKeptReadsReady, useServerReachable } from './offline/offline';
import { useSession } from './session';
import { sendPreferences, unsentPreferences } from './unsent-preferences';

/** Sends the account the languages and the time format picked while its server
 *  was out of reach, each time the server answers again, and goes by them
 *  meanwhile. */
export function useUnsentPreferences(): void {
  const { client, user, setUser } = useSession();
  const queryClient = useQueryClient();
  const ready = useKeptReadsReady();
  const reachable = useServerReachable();
  const resend = useEffectEvent(() => {
    const unsent = unsentPreferences(queryClient);
    if (client && user && unsent) {
      setUser({ ...user, ...unsent });
      void sendPreferences(client, queryClient);
    }
  });
  useEffect(() => {
    if (client && ready && reachable) {
      resend();
    }
  }, [client, ready, reachable]);
}

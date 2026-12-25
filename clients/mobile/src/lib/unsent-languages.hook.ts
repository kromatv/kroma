import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent } from 'react';
import { useKeptReadsReady, useServerReachable } from './offline/offline';
import { useSession } from './session';
import { sendLanguages, unsentLanguages } from './unsent-languages';

/** Sends the account the playback languages picked while its server was out of
 *  reach, each time the server answers again, and plays by them meanwhile. */
export function useUnsentLanguages(): void {
  const { client, user, setUser } = useSession();
  const queryClient = useQueryClient();
  const ready = useKeptReadsReady();
  const reachable = useServerReachable();
  const resend = useEffectEvent(() => {
    const unsent = unsentLanguages(queryClient);
    if (client && user && unsent) {
      setUser({ ...user, ...unsent });
      void sendLanguages(client, queryClient);
    }
  });
  useEffect(() => {
    if (client && ready && reachable) {
      resend();
    }
  }, [client, ready, reachable]);
}

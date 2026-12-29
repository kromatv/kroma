import { KromaEvents } from '@kromatv/client/events';
import { flagsListener } from '@kromatv/client/flags';
import { inboxListener, type QueryClient } from '@kromatv/client/query';
import { useFlagValues } from '@kromatv/core/react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent } from 'react';

/** Keeps what the app holds of the signed-in `account` in step with what the
 *  server says, over one event stream: its inbox and the counts, and the
 *  features it has. Mount once, near the root and inside the `FlagsProvider`. */
export function useAccountStream(client: QueryClient | null, account: string | null): void {
  const queryClient = useQueryClient();
  const flags = useFlagValues();
  const held = useEffectEvent(() => flags);
  useEffect(() => {
    if (!client || !account) {
      return undefined;
    }
    const refresh = () => client.refreshSession();
    const listeners = [
      inboxListener(queryClient, client.query.notifications.list().queryKey),
      flagsListener({ held: () => held(), refresh: () => void refresh() }),
    ];
    const events = new KromaEvents(client.baseUrl, {
      token: () => client.sessionToken,
      refresh,
      onEvent: (event) => listeners.forEach((listener) => listener(event)),
    });
    events.connect();
    return () => events.close();
  }, [client, account, queryClient]);
}

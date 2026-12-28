import { flagsListener } from '@kromatv/client/flags';
import { useFlagValues } from '@kromatv/core/react';
import { useEffect, useEffectEvent } from 'react';
import { useConnection } from '#tv/shared/providers/connection';

/** Keeps the features the signed-in profile has in step with what the server
 *  says over the event socket. */
export function useFlagsRefresh(): void {
  const { client, events } = useConnection();
  const flags = useFlagValues();
  const held = useEffectEvent(() => flags);
  useEffect(() => {
    if (!client) {
      return undefined;
    }
    return events.listen({
      onOpen: () => undefined,
      onEvent: flagsListener({
        held: () => held(),
        refresh: () => void client.refreshSession(),
      }),
    });
  }, [client, events]);
}

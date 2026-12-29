import { useT } from '@kromatv/ui';
import { whenIdle } from '@kromatv/ui/kit';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { CastLink, type CastReceiverNow } from '#tv/features/cast/cast-link';
import { createCastOrders } from '#tv/features/cast/cast-orders';
import type { WakeHintSource } from '#tv/features/cast/wake-hint';
import { useCastBridge } from '#tv/shared/cast/cast-bridge';
import { useCastControllerStore } from '#tv/shared/cast/controllers';
import type { DeviceIdentity } from '#tv/shared/device/device-identity';
import { useNav } from '#tv/shared/navigation/router';
import { useAuth } from '#tv/shared/providers/auth';

const OPEN_WITHIN_MS = 3000;

type Say = Pick<CastReceiverNow, 'client' | 'name' | 'platform'>;

interface CastLinkHost extends Say {
  deviceId: DeviceIdentity;
  wake: WakeHintSource | undefined;
  listening: boolean;
}

function useReceiverNow(said: Say): RefObject<CastReceiverNow> {
  const t = useT();
  const nav = useNav();
  const { user } = useAuth();
  const now = { ...said, bridge: useCastBridge(), nav, t, user };
  const latest = useRef(now);
  useEffect(() => {
    latest.current = now;
  });
  return latest;
}

/** Keeps this television on its server's list of receivers while `listening`,
 * from the first moment it has nothing to draw, and carries out what a remote
 * asks of it. */
export function useCastLink(host: CastLinkHost): void {
  const { client, deviceId, name, platform, wake, listening } = host;
  const remotes = useCastControllerStore();
  const [orders] = useState(createCastOrders);
  const latest = useReceiverNow({ client, name, platform });

  useEffect(() => {
    if (!listening) {
      return undefined;
    }
    const now = () => latest.current;
    const link = new CastLink({ client, receiverId: deviceId(), now, orders, remotes, wake });
    const stopWaiting = whenIdle(() => link.open(), OPEN_WITHIN_MS);
    return () => {
      stopWaiting();
      link.close();
    };
  }, [listening, client, deviceId, orders, remotes, wake, latest]);
}

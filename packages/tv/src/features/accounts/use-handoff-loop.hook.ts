import type { KromaClient } from '@kromatv/client';
import {
  type HandoffBeaconHandle,
  type HandoffBeaconView,
  type LanDiscoveryBridge,
  startHandoff,
} from '@kromatv/core';
import { useStableCallback } from '@kromatv/ui/kit';
import { type RefObject, useEffect, useRef, useState } from 'react';
import type { DeviceIdentity } from '#tv/shared/device/device-identity';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnection } from '#tv/shared/providers/connection';
import { useEnv } from '#tv/shared/providers/env';
import { useResetWhenOff } from '#tv/shared/switched-off.hook';

interface HandoffLoop {
  client: KromaClient | null;
  lan: LanDiscoveryBridge | undefined;
  name: string;
  deviceId: DeviceIdentity;
}

/** The server a signed-out television waits at. A boot still reading its
 * session is not signed out yet: its beacon would come down a round trip later. */
function useServerToWaitAt(): string | null {
  const { user, ready } = useAuth();
  const { activeServerUrl } = useConnection();
  return ready && !user ? activeServerUrl : null;
}

function useRenaming(running: RefObject<HandoffBeaconHandle | null>, name: string) {
  useEffect(() => {
    running.current?.rename(name);
  }, [running, name]);
}

/** The beacon this television waits under while it is signed out, or null. A new
 * name is a rename: starting over would blank the check on screen and leave
 * the link silent for a moment. */
export function useHandoffLoop({ client, lan, name, deviceId }: HandoffLoop) {
  const { login } = useAuth();
  const { platform } = useEnv();
  const server = useServerToWaitAt();
  const [beacon, setBeacon] = useState<HandoffBeaconView | null>(null);
  const running = useRef<HandoffBeaconHandle | null>(null);
  const latestName = useStableCallback(() => name);

  useResetWhenOff({ on: Boolean(client && server), reset: () => setBeacon(null) });

  useEffect(() => {
    if (!client || !server) {
      return undefined;
    }
    const handoff = startHandoff({
      client,
      deviceId: deviceId(),
      name: latestName(),
      platform,
      publish: lan?.publish,
      onBeacon: setBeacon,
      onAuthenticated: (result) => login(result, server),
    });
    running.current = handoff;
    return () => {
      running.current = null;
      handoff.stop();
    };
  }, [client, server, platform, login, lan, deviceId, latestName]);

  useRenaming(running, name);

  return beacon;
}

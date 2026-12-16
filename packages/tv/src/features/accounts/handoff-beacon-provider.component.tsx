// Publishes this TV's handoff beacon for as long as it is signed out, and signs
// in the moment a phone on the same network grants it an account.
//
// Mounted above the router, like the cast receiver: the beacon has to be up on
// whichever gate screen the TV happens to be showing, not only on the one that
// mentions it. Renders nothing.
//
// The beacon goes up at the server always, and on this television's own link
// when the shell handed a stack in to publish with (see TvApp's `lan`).

import type { KromaClient } from '@kromatv/client';
import {
  type HandoffBeaconHandle,
  type HandoffBeaconView,
  type LanDiscoveryBridge,
  startHandoff,
} from '@kromatv/core';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnection } from '#tv/shared/providers/connection';
import { useEnv } from '#tv/shared/providers/env';
import { HandoffBeaconContext } from '#tv/shared/providers/handoff-beacon';
import { createDeviceIdentity, type DeviceIdentity } from '#tv/shared/device/device-identity';

export function HandoffBeaconProvider({
  client,
  lan,
  name,
  children,
  identity: suppliedIdentity,
}: Readonly<{
  client: KromaClient | null;
  lan?: LanDiscoveryBridge;
  name: string;
  children: ReactNode;
  identity?: DeviceIdentity;
}>) {
  const [ownedIdentity] = useState(createDeviceIdentity);
  const deviceId = suppliedIdentity ?? ownedIdentity;
  const [beacon, setBeacon] = useState<HandoffBeaconView | null>(null);
  const { user, ready, login } = useAuth();
  const { activeServerUrl } = useConnection();
  const { platform } = useEnv();
  const signedIn = Boolean(user);
  const running = useRef<HandoffBeaconHandle | null>(null);

  // A new name is a rename, not a restart: the loop retires the beacon already
  // out there in the same announce, where tearing the loop down and standing it
  // up again would blank the screen's check string and go through a moment with
  // nothing on the link at all.
  const latest = useRef(name);
  useEffect(() => {
    latest.current = name;
  });

  const waiting = ready && !!client && !!activeServerUrl && !signedIn;
  const [wasWaiting, setWasWaiting] = useState(waiting);
  if (wasWaiting !== waiting) {
    setWasWaiting(waiting);
    if (!waiting) {
      setBeacon(null);
    }
  }

  useEffect(() => {
    // Only a signed-out TV waits: once there is an account, the beacon has done
    // its job and would only offer a second one. A boot still resuming its
    // session is not signed out either, or the beacon goes up and is retracted
    // a round trip later.
    if (!ready || !client || !activeServerUrl || signedIn) {
      return undefined;
    }
    const handoff = startHandoff({
      client,
      deviceId: deviceId(),
      name: latest.current,
      platform,
      publish: lan?.publish,
      onBeacon: setBeacon,
      onAuthenticated: (result) => login(result, activeServerUrl),
    });
    running.current = handoff;
    return () => {
      running.current = null;
      handoff.stop();
    };
  }, [ready, client, activeServerUrl, signedIn, platform, login, lan, deviceId]);

  useEffect(() => {
    running.current?.rename(name);
  }, [name]);

  return <HandoffBeaconContext.Provider value={beacon}>{children}</HandoffBeaconContext.Provider>;
}

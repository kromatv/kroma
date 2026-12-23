// Registers this TV as a cast receiver: announces itself over the event
// socket and applies remote commands, with an HTTP polling fallback for
// when the socket won't come up. Renders nothing.

import type { KromaClient } from '@kromatv/client';
import type { LanDiscoveryBridge } from '@kromatv/core';
import { useForeground } from '@kromatv/ui';
import { type ReactNode, useState } from 'react';
import { useForgetWake } from '#tv/features/cast/forget-wake.hook';
import { useCastLink } from '#tv/features/cast/use-cast-link.hook';
import { useCastRecord } from '#tv/features/cast/use-cast-record.hook';
import type { WakeHintSource } from '#tv/features/cast/wake-hint';
import { CastPlaybackProvider } from '#tv/shared/cast/cast-bridge';
import { CastControllersProvider } from '#tv/shared/cast/controllers';
import { createDeviceIdentity, type DeviceIdentity } from '#tv/shared/device/device-identity';
import { useAuth } from '#tv/shared/providers/auth';
import { useEnv } from '#tv/shared/providers/env';
import { useDevicePreferences } from '#tv/shared/settings/device-preferences';
import { useStoredPref } from '#tv/shared/settings/store';

/** Mounts the cast receiver above the router so casting works even on the
 * signed-out picker; `client` is a prop (not `useClient()`) because it may
 * legitimately be null before a server is configured. */
export function CastReceiverProvider({
  client,
  lan,
  wake,
  name,
  children,
  identity: suppliedIdentity,
}: Readonly<{
  client: KromaClient | null;
  lan?: LanDiscoveryBridge;
  wake?: WakeHintSource;
  name: string;
  children: ReactNode;
  identity?: DeviceIdentity;
}>) {
  const [ownedIdentity] = useState(createDeviceIdentity);
  const identity = suppliedIdentity ?? ownedIdentity;
  return (
    <CastControllersProvider>
      <CastPlaybackProvider>
        {client ? (
          <CastReceiver client={client} lan={lan} wake={wake} name={name} identity={identity} />
        ) : null}
        {children}
      </CastPlaybackProvider>
    </CastControllersProvider>
  );
}

function CastReceiver({
  client,
  lan,
  wake,
  name,
  identity: deviceId,
}: Readonly<{
  identity: DeviceIdentity;
  client: KromaClient;
  lan?: LanDiscoveryBridge;
  wake?: WakeHintSource;
  name: string;
}>) {
  const { user, ready } = useAuth();
  const { platform } = useEnv();
  const [allowed] = useStoredPref(useDevicePreferences().castReceiver);
  const inFront = useForeground();
  const signedIn = ready && Boolean(user);
  const castable = signedIn && allowed !== 'off';

  useForgetWake({ client, deviceId, signedIn, castable: allowed });
  useCastRecord({ castable, deviceId, name, platform, lan });
  useCastLink({ client, deviceId, name, platform, wake, listening: castable && inFront });
  return null;
}

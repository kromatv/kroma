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
import type { LanDiscoveryBridge } from '@kromatv/core';
import { type ReactNode, useState } from 'react';
import { useHandoffLoop } from '#tv/features/accounts/use-handoff-loop.hook';
import { createDeviceIdentity, type DeviceIdentity } from '#tv/shared/device/device-identity';
import { HandoffBeaconContext } from '#tv/shared/providers/handoff-beacon';

export function HandoffBeaconProvider({
  client,
  lan,
  name,
  children,
  identity,
}: Readonly<{
  client: KromaClient | null;
  lan?: LanDiscoveryBridge;
  name: string;
  children: ReactNode;
  identity?: DeviceIdentity;
}>) {
  const [ownedIdentity] = useState(createDeviceIdentity);
  const beacon = useHandoffLoop({ client, lan, name, deviceId: identity ?? ownedIdentity });
  return <HandoffBeaconContext.Provider value={beacon}>{children}</HandoffBeaconContext.Provider>;
}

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

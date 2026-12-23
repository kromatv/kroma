import { beaconTxt, type LanDiscoveryBridge } from '@kromatv/core';
import { useEffect } from 'react';
import type { DeviceIdentity } from '#tv/shared/device/device-identity';

interface CastRecord {
  castable: boolean;
  deviceId: DeviceIdentity;
  name: string;
  platform: string;
  lan: LanDiscoveryBridge | undefined;
}

/** Says on the link that this television is up while it is `castable`, so a
 * phone lists it before the server's next beat. It authorizes nothing.
 *
 * A device can only have one record on the link, and the handoff beacon
 * publishes the other one while signed out. React runs every cleanup of a commit
 * before any create, so the handover leaves no gap; a third publisher would need
 * a single owner for the record. */
export function useCastRecord({ castable, deviceId, name, platform, lan }: CastRecord): void {
  useEffect(() => {
    const publish = lan?.publish;
    if (!castable || !publish) {
      return undefined;
    }
    try {
      return publish({
        name,
        txt: beaconTxt({ state: 'ready', name, platform, receiver: deviceId() }),
      });
    } catch {
      // A platform that refuses to publish still casts through the server.
      return undefined;
    }
  }, [castable, platform, lan, name, deviceId]);
}

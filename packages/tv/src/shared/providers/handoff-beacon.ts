// Here because the gate's screens print it and shared/ may not reach into a feature.

import type { HandoffBeaconView } from '@kromatv/core';
import { createContext, useContext } from 'react';

export const HandoffBeaconContext = createContext<HandoffBeaconView | null>(null);

/** The beacon this TV is currently waiting under, or null when it is not
 * waiting: signed in, off the local network, or on a server without handoff. */
export function useHandoffBeacon(): HandoffBeaconView | null {
  return useContext(HandoffBeaconContext);
}

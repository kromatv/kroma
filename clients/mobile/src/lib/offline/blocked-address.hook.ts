import { isLanBase } from '@kromatv/core';
import { NetworkStateType, useNetworkState } from 'expo-network';

const PUBLIC_NAME = /^https?:\/\/[^/:?#]+\.[^/:?#]+/i;

function isPublicAddress(address: string): boolean {
  const base = address.includes('://') ? address : `http://${address}`;
  return PUBLIC_NAME.test(base) && !isLanBase(base);
}

/** Tells whether the network the phone is on could be what keeps a server from
 *  answering: a Wi-Fi network, and an address outside it. Offices, schools and
 *  hotels often block the addresses their firewall has never seen. */
export function useMayBeBlocked(): (address: string) => boolean {
  const onWifi = useNetworkState().type === NetworkStateType.WIFI;
  return (address) => onWifi && isPublicAddress(address);
}

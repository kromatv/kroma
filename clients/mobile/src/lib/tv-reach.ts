import { httpReach, type WakeKeys, type WakeReach } from '@kromatv/core';
import { lanReach } from '@kromatv/lan-reach';
import * as SecureStore from 'expo-secure-store';

function kept(prefix: string): WakeKeys {
  const name = (address: string) => `${prefix}.${address}`;
  return {
    get: (address) => SecureStore.getItemAsync(name(address)),
    set: (address, value) => SecureStore.setItemAsync(name(address), value),
    forget: (address) => SecureStore.deleteItemAsync(name(address)),
  };
}

/** What this phone can do to a television on its network. Where the binary
 * carries the native half, its socket trusts the key a television's own
 * certificate carries and it can send the Wake-on-LAN packet; what a
 * television gave when it was accepted on its screen, and that key, are kept
 * in the keychain. */
export const tvReach: WakeReach = {
  ...httpReach,
  ...lanReach(),
  keys: kept('kroma.tv-key'),
  pins: kept('kroma.tv-pin'),
};

import { useSyncExternalStore } from 'react';
import { artVault } from './phone-art';

/** The bytes the phone's kept pictures take, read again once they are cleared. */
export function useKeptArtBytes(): number {
  useSyncExternalStore(artVault.subscribe, artVault.snapshot);
  return artVault.bytes();
}

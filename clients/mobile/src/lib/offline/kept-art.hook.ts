import { useSyncExternalStore } from 'react';
import { artVault } from './phone-art';

const keptBytes = () => artVault.bytes();

/** The bytes the phone's kept pictures take, read again once they are cleared. */
export function useKeptArtBytes(): number {
  return useSyncExternalStore(artVault.subscribe, keptBytes);
}

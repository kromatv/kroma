import type { KeptStore } from '@kromatv/client/query';
import { AppState } from 'react-native';
import type { QueryVault } from './query-vault';

const ignore = () => undefined;

/** The phone's place for kept reads: each answer goes into `vault`, which is
 *  trimmed when the app leaves the screen. */
export function vaultStore(vault: QueryVault): KeptStore {
  return {
    save(answered) {
      for (const query of answered) {
        vault.keep(query).catch(ignore);
      }
    },
    onLeaving(listener) {
      const leaving = AppState.addEventListener('change', (state) => {
        if (state !== 'active') {
          listener();
          vault.trim().catch(ignore);
        }
      });
      return () => leaving.remove();
    },
  };
}

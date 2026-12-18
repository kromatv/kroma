import type { QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { keptQueries } from './kept-queries';
import type { QueryVault } from './query-vault';

const SAVE_AFTER_MS = 3000;

/** Saves the reads `client` keeps for the server at `baseUrl` into `vault`: a
 *  moment after an answer lands, at once when the app leaves the screen, and on
 *  stop. Writes run one after the other. Returns the stop. */
export function keepQueries(client: QueryClient, baseUrl: string, vault: QueryVault): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let writing: Promise<void> = Promise.resolve();
  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    const kept = keptQueries(client, baseUrl);
    writing = writing.then(() => vault.write(kept)).catch(() => undefined);
  };
  const flush = () => {
    if (timer !== undefined) {
      save();
    }
  };
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'success' && timer === undefined) {
      timer = setTimeout(save, SAVE_AFTER_MS);
    }
  });
  const leaving = AppState.addEventListener('change', (state) => {
    if (state !== 'active') {
      flush();
    }
  });
  return () => {
    unsubscribe();
    leaving.remove();
    flush();
  };
}

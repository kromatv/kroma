import type { ShowId } from '@kromatv/client/media';
import type { QueryClient as Kroma } from '@kromatv/client/query';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useDownloads } from '#mobile/lib/downloads';
import { useKeptReadsReady, useServerReachable } from './offline';
import { artVault, phoneArt } from './phone-art';
import { warmArt } from './warm-art';
import { warmReads } from './warm-reads';

function useOnScreen(): boolean {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const change = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => change.remove();
  }, []);
  return active;
}

/** Readies the phone for its server going out of reach: each time the app
 *  comes to the screen with the server answering, fetches what `warmReads`
 *  names, around the shows downloaded on this phone, then the grids' posters. */
export function useWarmReads(client: Kroma | null): void {
  const queryClient = useQueryClient();
  const reachable = useServerReachable();
  const ready = useKeptReadsReady();
  const onScreen = useOnScreen();
  const { entries } = useDownloads();
  const downloadedShows = useRef<ShowId[]>([]);

  useEffect(() => {
    downloadedShows.current = entries.flatMap(({ item }) => (item.showId ? [item.showId] : []));
  }, [entries]);

  useEffect(() => {
    if (client && reachable && ready && onScreen) {
      void warmReads({ client, queryClient, downloadedShows: downloadedShows.current }).then(() =>
        warmArt({ client, queryClient, vault: artVault }, phoneArt),
      );
    }
  }, [client, queryClient, reachable, ready, onScreen]);
}

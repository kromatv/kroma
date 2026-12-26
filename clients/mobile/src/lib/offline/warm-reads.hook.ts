import type { ShowId } from '@kromatv/client/media';
import type { QueryClient as Kroma } from '@kromatv/client/query';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useDownloads } from '#mobile/lib/downloads';
import { useOnScreen } from '#mobile/lib/on-screen.hook';
import { onceQuiet } from '#mobile/lib/quiet';
import { useKeptReadsReady, useServerReachable } from './offline';
import { artVault, phoneArt } from './phone-art';
import { warmArt } from './warm-art';
import { warmReads } from './warm-reads';

/** Readies the phone for its server going out of reach: each time the app
 *  comes to the screen with the server answering, and once the page it opens on
 *  is drawn, fetches what `warmReads` names, around the shows downloaded on this
 *  phone, then the grids' posters. */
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
    if (!client || !reachable || !ready || !onScreen) {
      return undefined;
    }
    let live = true;
    const warm = async () => {
      await onceQuiet(queryClient);
      if (live) {
        await warmReads({ client, queryClient, downloadedShows: downloadedShows.current });
        await warmArt({ client, queryClient, vault: artVault }, phoneArt);
      }
    };
    void warm();
    return () => {
      live = false;
    };
  }, [client, queryClient, reachable, ready, onScreen]);
}

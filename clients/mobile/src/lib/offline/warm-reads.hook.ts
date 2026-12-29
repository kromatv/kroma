import type { QueryClient as Kroma } from '@kromatv/client/query';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useDownloads } from '#mobile/lib/downloads';
import { useHomeLayouts } from '#mobile/lib/home-layouts.hook';
import { useOnScreen } from '#mobile/lib/on-screen.hook';
import { onceQuiet } from '#mobile/lib/quiet';
import { useKeptReadsReady, useServerReachable } from './offline';
import { artVault, phoneArt } from './phone-art';
import { warmArt } from './warm-art';
import { type WarmSource, warmReads } from './warm-reads';

function useWanted() {
  const { entries } = useDownloads();
  const layouts = useHomeLayouts();
  const wanted = useRef<Pick<WarmSource, 'downloadedShows' | 'layouts'>>({
    downloadedShows: [],
    layouts,
  });

  useEffect(() => {
    const downloadedShows = entries.flatMap(({ item }) => (item.showId ? [item.showId] : []));
    wanted.current = { downloadedShows, layouts };
  }, [entries, layouts]);
  return wanted;
}

/** Readies the phone for its server going out of reach: each time the app
 *  comes to the screen with the server answering, and once the page it opens on
 *  is drawn, fetches what `warmReads` names, around the shows downloaded on this
 *  phone, then the grids' posters. */
export function useWarmReads(client: Kroma | null): void {
  const queryClient = useQueryClient();
  const reachable = useServerReachable();
  const ready = useKeptReadsReady();
  const onScreen = useOnScreen();
  const wanted = useWanted();

  useEffect(() => {
    if (!client || !reachable || !ready || !onScreen) {
      return undefined;
    }
    let live = true;
    const warm = async () => {
      await onceQuiet(queryClient);
      if (live) {
        await warmReads({ client, queryClient, ...wanted.current });
        await warmArt({ client, queryClient, vault: artVault }, phoneArt);
      }
    };
    void warm();
    return () => {
      live = false;
    };
  }, [client, queryClient, reachable, ready, onScreen, wanted]);
}

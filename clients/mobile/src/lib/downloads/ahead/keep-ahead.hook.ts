import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { useQueryClient } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system/legacy';
import { NetworkStateType, useNetworkState } from 'expo-network';
import { usePathname } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { useKeptReadsReady, useServerReachable } from '#mobile/lib/offline/offline';
import { useOnScreen } from '#mobile/lib/on-screen.hook';
import { onceQuiet } from '#mobile/lib/quiet';
import { useDownloads } from '../downloads';
import { entriesBytes } from '../watched';
import { planAhead } from './plan';
import { type AheadRoom, roomInBytes } from './room';
import { titlesAhead } from './titles';

const PLAYING = /^\/(player|trailer)(\/|$)/;
const FREE_NETWORKS = new Set([NetworkStateType.WIFI, NetworkStateType.ETHERNET]);

type Way = 'open' | 'closed' | 'unknown';

function useWay(): Way {
  const { type } = useNetworkState();
  const playing = PLAYING.test(usePathname());
  if (type === undefined) {
    return 'unknown';
  }
  return FREE_NETWORKS.has(type) && !playing ? 'open' : 'closed';
}

function useReady(): boolean {
  const reachable = useServerReachable();
  const ready = useKeptReadsReady();
  const onScreen = useOnScreen();
  return reachable && ready && onScreen;
}

function useLook(client: KromaClient | null): void {
  const queryClient = useQueryClient();
  const { ahead, entries } = useDownloads();
  const { room, taken, follow } = ahead;

  const settle = useEffectEvent((titles: MediaItem[], space: { room: AheadRoom; free: number }) => {
    const held = entriesBytes(entries.filter(({ itemId }) => taken.includes(itemId)));
    const bytes = roomInBytes(space.room, { held, free: space.free });
    return follow(planAhead(titles, { entries, taken }, bytes));
  });

  useEffect(() => {
    if (!client) {
      return undefined;
    }
    let live = true;
    const look = async () => {
      await onceQuiet(queryClient);
      const titles = await titlesAhead(client);
      const free = await FileSystem.getFreeDiskStorageAsync();
      if (live) {
        await settle(titles, { room, free });
      }
    };
    void look().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [client, queryClient, room]);
}

/** Keeps on the phone what the account `client` signs in is likely to watch
 * next, within the room it gave: looks again each time the app comes to the
 * screen on Wi-Fi with nothing downloading, a title was watched or the room
 * changed. Its transfers stop off Wi-Fi and behind the player. */
export function useKeepAhead(client: KromaClient | null): void {
  const { ahead, loaded, downloading, paused, queuedItems } = useDownloads();
  const way = useWay();
  const ready = useReady();
  const inQueue = [...downloading, ...paused].map(({ item }) => item).concat(queuedItems);
  const moving = inQueue.some(({ id }) => ahead.taken.includes(id));
  const quiet = loaded && inQueue.length === 0;
  const due = ahead.room > 0 && way === 'open' && ready && quiet;

  useLook(due ? client : null);

  const stop = useEffectEvent(() => ahead.standAside());
  useEffect(() => {
    if (way === 'closed' && moving) {
      stop();
    }
  }, [way, moving]);
}

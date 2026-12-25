import type { MediaItem } from '@kromatv/client/media';
import type { QueryClient as Kroma } from '@kromatv/client/query';
import { useStableCallback } from '@kromatv/ui/kit';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import {
  keepPosition,
  listPosition,
  refreshPositions,
  useProgressQueue,
} from '#mobile/lib/progress';
import { type HeartbeatSnapshot, reachedEnd, savedPosition } from './heartbeat';

const SAVE_EVERY_MS = 10_000;

interface Played {
  client: Kroma;
  item: MediaItem;
}

type Save = (played: Played, write: typeof keepPosition) => Promise<boolean>;

function useSave(snapshot: () => HeartbeatSnapshot): Save {
  const queue = useProgressQueue();
  const queryClient = useQueryClient();
  return useStableCallback(({ client, item }: Played, write: typeof keepPosition) => {
    const now = snapshot();
    if (now.positionSec <= 0) {
      return Promise.resolve(false);
    }
    const position = savedPosition(now);
    const hold = () => {
      queue.remember({ itemId: item.id, ...position, reachedEnd: reachedEnd(now) });
      return false;
    };
    const settle = () => {
      queue.settle(item.id);
      return true;
    };
    write({ queryClient, client }, { item, ...position });
    hold();
    return client.playback
      .save(item.id, position.positionMs, position.durationMs)
      .then(settle, hold);
  });
}

/** Keeps where `item` is while the caller is mounted, on this phone first and
 *  then on the server: every ten seconds, as the app leaves the screen, and as
 *  the player closes. */
export function useSavedPosition({
  client,
  item,
  snapshot,
}: Played & { snapshot: () => HeartbeatSnapshot }): void {
  const queryClient = useQueryClient();
  const save = useSave(snapshot);
  useEffect(() => {
    const played = { client, item };
    const close = async () => {
      if (await save(played, listPosition)) {
        await refreshPositions(queryClient, client.baseUrl);
      }
    };
    const timer = setInterval(() => void save(played, keepPosition), SAVE_EVERY_MS);
    const leaving = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        void save(played, listPosition);
      }
    });
    return () => {
      clearInterval(timer);
      leaving.remove();
      void close();
    };
  }, [client, item, queryClient, save]);
}

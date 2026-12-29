import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

/** The slice of the engine persistence needs, shared by `<video>` and AVPlay. */
export interface PersistPort {
  getPosition: () => number;
  getDuration: () => number;
  paused: boolean;
  endedNonce: number;
}

const SAVE_EVERY_MS = 10_000;
const FIRST_WORTH_SAVING_SEC = 5;

interface Spot {
  positionMs: number;
  durationMs: number;
}

function spotWorthSaving({ getPosition, getDuration }: PersistPort): Spot | null {
  const total = getDuration();
  const position = getPosition();
  if (!Number.isFinite(total) || total <= 0 || position < FIRST_WORTH_SAVING_SEC) {
    return null;
  }
  return { positionMs: position * 1000, durationMs: total * 1000 };
}

function saveSpot(client: KromaClient, item: MediaItem, port: PersistPort): void {
  const spot = client.hasAuth ? spotWorthSaving(port) : null;
  if (spot) {
    void client.playback.save(item.id, spot.positionMs, spot.durationMs).catch(() => undefined);
  }
}

/** Persists progress every 10 s, on pause, and on exit; the server turns a
 * position past the credits or the played threshold into a watched flag. The
 * resume position is applied by `useDirectPlayback` as `startSec`, not
 * re-seeked here. */
export function useResumeAndPersist(client: KromaClient, item: MediaItem, port: PersistPort): void {
  const portRef = useRef(port);
  useEffect(() => {
    portRef.current = port;
  });

  const save = useCallback(() => saveSpot(client, item, portRef.current), [client, item]);

  useEffect(() => {
    if (!client.hasAuth) {
      return undefined;
    }
    const interval = setInterval(save, SAVE_EVERY_MS);
    return () => clearInterval(interval);
  }, [client, save]);

  useLayoutEffect(() => save, [save]);

  useEffect(() => {
    if (port.paused) {
      save();
    }
  }, [port.paused, save]);

  useEffect(() => {
    if (port.endedNonce > 0 && client.hasAuth) {
      void client.playback.markWatched(item.id).catch(() => undefined);
    }
  }, [port.endedNonce, client, item]);
}

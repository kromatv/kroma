import { resumeSeconds } from '@kromatv/core';
import { type RefObject, useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { addMediaListeners } from '#web/features/playback/element/media-listeners';
import { openingProgress } from '#web/features/playback/stream/opening-progress';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useWatched } from '#web/shared/lib/providers/watched';

const SAVE_EVERY_MS = 10_000;

const NOT_YET_WATCHING_SEC = 5;

function useResumeAt(item: MovieView): number | null {
  const { client, user } = useAuth();
  const viewer = user?.id;
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  useEffect(() => {
    if (!viewer) {
      return undefined;
    }
    let cancelled = false;
    openingProgress(client, { itemId: item.id, viewer })
      .then((progress) => {
        const at = resumeSeconds(progress, item.durationMs);
        if (!cancelled && at > 0) {
          setResumeAt(at);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client, viewer, item.id, item.durationMs]);
  return resumeAt;
}

function lengthSec(v: HTMLVideoElement, durationMs: number | null | undefined): number | null {
  const seconds = durationMs ? durationMs / 1000 : v.duration;
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

interface Progress {
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Names the `<video>` on screen: a new value is a new element to listen to. */
  mounted: string;
  item: MovieView;
  /** Absolute: the element's own clock starts at the anchor. */
  getPosition: () => number;
}

function useSaveProgress({ videoRef, item, getPosition }: Progress): () => void {
  const { client, user } = useAuth();
  const { noteWatched } = useWatched();
  const viewer = user?.id;
  return useCallback(() => {
    const v = videoRef.current;
    const length = viewer && v && lengthSec(v, item.durationMs);
    const position = getPosition();
    if (!length || position < NOT_YET_WATCHING_SEC) {
      return;
    }
    client.playback
      .save(item.id, position * 1000, length * 1000)
      .then((receipt) => receipt.watched && noteWatched(item.id))
      .catch(() => undefined);
  }, [videoRef, client, viewer, item.id, item.durationMs, getPosition, noteWatched]);
}

/**
 * Per-user resume + progress persistence for the player. Answers the second the
 * film opened on, and writes progress every 10 s / on pause / on close. The server
 * decides when a position counts as watched and says so in its answer.
 */
export function useResumeProgress(progress: Progress): number | null {
  const { videoRef, mounted, item } = progress;
  const viewer = useAuth().user?.id;
  const { setWatched } = useWatched();
  const saveProgress = useSaveProgress(progress);

  useEffect(() => {
    const interval = setInterval(saveProgress, SAVE_EVERY_MS);
    window.addEventListener('beforeunload', saveProgress);
    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeunload', saveProgress);
    };
  }, [saveProgress]);

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `mounted` is the trigger; the <video> is keyed by it.
  useEffect(() => {
    const v = videoRef.current;
    return viewer && v
      ? addMediaListeners(v, [
          ['pause', saveProgress],
          ['ended', () => setWatched(item.id, true)],
        ])
      : undefined;
  }, [videoRef, mounted, viewer, saveProgress, setWatched, item.id]);

  // The element is still there for a layout effect's cleanup, and gone for an effect's.
  useLayoutEffect(() => saveProgress, [saveProgress]);

  return useResumeAt(item);
}

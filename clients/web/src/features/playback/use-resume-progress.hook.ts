import { resumeSeconds } from '@kromatv/core';
import { type RefObject, useEffect, useLayoutEffect, useState } from 'react';
import { addMediaListeners } from '#web/features/playback/element/media-listeners';
import { openingProgress } from '#web/features/playback/stream/opening-progress';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useWatched } from '#web/shared/lib/providers/watched';
import { whenAnswered } from '@kromatv/core/react';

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
    return whenAnswered(openingProgress(client, { itemId: item.id, viewer }), (progress) => {
      const at = resumeSeconds(progress, item.durationMs);
      if (at > 0) {
        setResumeAt(at);
      }
    });
  }, [client, viewer, item.id, item.durationMs]);
  return resumeAt;
}

function lengthSec(v: HTMLVideoElement, durationMs: number | null | undefined): number | null {
  const seconds = durationMs ? durationMs / 1000 : v.duration;
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

interface Progress {
  videoRef: RefObject<HTMLVideoElement | null>;
  mounted: string;
  item: MovieView;
  getPosition: () => number;
}

type Save = 'save' | 'saveOnLeaving';

function useSaveProgress({ videoRef, item, getPosition }: Progress, save: Save): () => void {
  const { client, user } = useAuth();
  const { noteWatched } = useWatched();
  const viewer = user?.id;
  return () => {
    const v = videoRef.current;
    const length = viewer && v && lengthSec(v, item.durationMs);
    const position = getPosition();
    if (!length || position < NOT_YET_WATCHING_SEC) {
      return;
    }
    client.playback[save](item.id, position * 1000, length * 1000)
      .then((receipt) => receipt.watched && noteWatched(item.id))
      .catch(() => undefined);
  };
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
  const saveProgress = useSaveProgress(progress, 'save');
  const saveOnLeaving = useSaveProgress(progress, 'saveOnLeaving');

  useEffect(() => {
    const interval = setInterval(saveProgress, SAVE_EVERY_MS);
    return () => clearInterval(interval);
  }, [saveProgress]);

  useEffect(() => {
    window.addEventListener('pagehide', saveOnLeaving);
    return () => window.removeEventListener('pagehide', saveOnLeaving);
  }, [saveOnLeaving]);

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

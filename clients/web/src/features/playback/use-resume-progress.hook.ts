import { resumeSeconds } from '@kromatv/core';
import { useCallback, useEffect, useState } from 'react';
import { addMediaListeners } from '#web/features/playback/media-listeners';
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
    client.playback
      .itemProgress(item.id)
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

function useSaveProgress(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  item: MovieView,
  getPosition: () => number,
): () => void {
  const { client } = useAuth();
  const { noteWatched } = useWatched();
  return useCallback(() => {
    const v = videoRef.current;
    const length = v && lengthSec(v, item.durationMs);
    const position = getPosition();
    if (!length || position < NOT_YET_WATCHING_SEC) {
      return;
    }
    client.playback
      .save(item.id, position * 1000, length * 1000)
      .then((receipt) => receipt.watched && noteWatched(item.id))
      .catch(() => undefined);
  }, [videoRef, client, item.id, item.durationMs, getPosition, noteWatched]);
}

/**
 * Per-user resume + progress persistence for the player. Answers the second the
 * film opened on, and writes progress every 10 s / on pause / on close. The server
 * decides when a position counts as watched and says so in its answer.
 * `getPosition` is absolute: the element's own clock starts at the anchor.
 */
export function useResumeProgress(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  item: MovieView,
  getPosition: () => number,
): number | null {
  const viewer = useAuth().user?.id;
  const { setWatched } = useWatched();
  const saveProgress = useSaveProgress(videoRef, item, getPosition);
  const resumeAt = useResumeAt(item);

  useEffect(() => {
    if (!viewer) {
      return undefined;
    }
    const v = videoRef.current;
    const stopListening =
      v &&
      addMediaListeners(v, [
        ['pause', saveProgress],
        ['ended', () => setWatched(item.id, true)],
      ]);
    const interval = setInterval(saveProgress, SAVE_EVERY_MS);
    window.addEventListener('beforeunload', saveProgress);
    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeunload', saveProgress);
      stopListening?.();
      saveProgress();
    };
  }, [videoRef, viewer, saveProgress, setWatched, item.id]);

  return resumeAt;
}

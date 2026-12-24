import { type RefObject, useEffect, useRef } from 'react';

function takeLevels(v: HTMLVideoElement, from: HTMLVideoElement): void {
  v.volume = from.volume;
  v.muted = from.muted;
  v.defaultPlaybackRate = from.defaultPlaybackRate;
  v.playbackRate = from.defaultPlaybackRate;
}

/** Gives the `<video>` that `mounted` names the volume, the mute and the speed of
 * the one it replaces: a far seek or another sound is a new element. */
export function useKeptLevels(videoRef: RefObject<HTMLVideoElement | null>, mounted: string): void {
  const last = useRef<HTMLVideoElement | null>(null);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `mounted` is the trigger; the <video> is keyed by it.
  useEffect(() => {
    const v = videoRef.current;
    if (v && last.current && v !== last.current) {
      takeLevels(v, last.current);
    }
    last.current = v ?? last.current;
  }, [videoRef, mounted]);
}

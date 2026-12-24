import { type RefObject, useEffect, useRef } from 'react';
import { keepLoudness, readLoudness } from '#web/features/playback/element/kept-loudness';

function takeLevels(v: HTMLVideoElement, from: HTMLVideoElement): void {
  v.volume = from.volume;
  v.muted = from.muted;
  v.defaultPlaybackRate = from.defaultPlaybackRate;
  v.playbackRate = from.defaultPlaybackRate;
}

/** Gives the `<video>` that `mounted` names the volume, the mute and the speed of
 * the one it replaces: a far seek or another sound is a new element. The first one
 * takes the volume and the mute of the film before it. */
export function useKeptLevels(videoRef: RefObject<HTMLVideoElement | null>, mounted: string): void {
  const last = useRef<HTMLVideoElement | null>(null);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `mounted` is the trigger; the <video> is keyed by it.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) {
      return undefined;
    }
    if (!last.current) {
      Object.assign(v, readLoudness());
    } else if (v !== last.current) {
      takeLevels(v, last.current);
    }
    last.current = v;
    const keep = () => keepLoudness(v);
    v.addEventListener('volumechange', keep);
    return () => v.removeEventListener('volumechange', keep);
  }, [videoRef, mounted]);
}

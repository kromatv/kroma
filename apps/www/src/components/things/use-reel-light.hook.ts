import { useCallback, useMemo } from 'react';
import { Color } from 'three';
import { reelLight } from '#site/lib/reel-light';

/** Says what mean colour the film has at the second it is at, times `share`. */
export function useReelLight(film: HTMLVideoElement, share?: () => number): () => Color {
  const color = useMemo(() => new Color(), []);
  return useCallback(
    () => reelLight(film.currentTime, color).multiplyScalar(share?.() ?? 1),
    [film, share, color],
  );
}

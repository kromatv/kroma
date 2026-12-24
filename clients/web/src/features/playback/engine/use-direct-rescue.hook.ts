import { useEffect } from 'react';
import type { AnchoredStream } from '#web/features/playback/stream/use-anchored-stream.hook';

/** Swaps a file the bare `<video src>` cannot play for the HLS master, anchored
 * at the position it died at. */
export function useDirectRescue(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  {
    decision,
    mounted,
    restartAt,
    fallBackToHls,
  }: Pick<AnchoredStream, 'decision' | 'mounted' | 'restartAt' | 'fallBackToHls'>,
): void {
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `mounted` is the trigger; the <video> is keyed by it.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || decision.kind !== 'direct') {
      return undefined;
    }
    const onError = () => {
      restartAt(Math.floor(v.currentTime));
      fallBackToHls();
    };
    v.addEventListener('error', onError);
    return () => v.removeEventListener('error', onError);
  }, [videoRef, decision.kind, mounted, restartAt, fallBackToHls]);
}

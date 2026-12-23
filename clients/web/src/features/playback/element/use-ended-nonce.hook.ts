import { type RefObject, useEffect, useState } from 'react';

/** Counts the natural ends of the `<video>` that `mounted` names, which is what
 * autoplay waits for. */
export function useEndedNonce(
  videoRef: RefObject<HTMLVideoElement | null>,
  mounted: string,
): number {
  const [endedNonce, setEndedNonce] = useState(0);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `mounted` is the trigger; the <video> is keyed by it.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) {
      return undefined;
    }
    const onEnded = () => setEndedNonce((count) => count + 1);
    v.addEventListener('ended', onEnded);
    return () => v.removeEventListener('ended', onEnded);
  }, [videoRef, mounted]);
  return endedNonce;
}

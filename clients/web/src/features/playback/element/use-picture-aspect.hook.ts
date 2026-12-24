import { type RefObject, useEffect, useState } from 'react';
import { addMediaListeners } from '#web/features/playback/element/media-listeners';

/** Width over height of the picture on screen, undefined before there is one.
 * It is the DISPLAY size: anamorphic storage is already corrected, which the
 * catalog's dimensions are not. */
export function aspectOf(
  v: Pick<HTMLVideoElement, 'videoWidth' | 'videoHeight'>,
): number | undefined {
  return v.videoHeight > 0 ? v.videoWidth / v.videoHeight : undefined;
}

/** {@link aspectOf} the `<video>` that `mounted` names, read again on every
 * variant switch, which `resize` tells, not just on the first metadata. */
export function usePictureAspect(
  videoRef: RefObject<HTMLVideoElement | null>,
  mounted: string,
): number | undefined {
  const [aspect, setAspect] = useState<number | undefined>(undefined);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `mounted` is the trigger; the <video> is keyed by it.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) {
      return undefined;
    }
    const read = () => setAspect(aspectOf(v));
    read();
    return addMediaListeners(v, [
      ['resize', read],
      ['loadedmetadata', read],
    ]);
  }, [videoRef, mounted]);
  return aspect;
}

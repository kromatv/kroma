import { type RefObject, useEffect, useState } from 'react';
import { addMediaListeners } from '#web/features/playback/element/media-listeners';

export interface PictureInPicture {
  active: boolean;
  toggle: () => void;
}

/** The browser's own floating window for the `<video>` that `mounted` names: a
 * new name is a new element to follow, null is none yet. A browser without the
 * feature, or one that refuses, leaves things as they are. */
export function usePictureInPicture(
  videoRef: RefObject<HTMLVideoElement | null>,
  mounted: string | null,
): PictureInPicture {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || mounted === null) {
      return undefined;
    }
    return addMediaListeners(v, [
      ['enterpictureinpicture', () => setActive(true)],
      ['leavepictureinpicture', () => setActive(false)],
    ]);
  }, [videoRef, mounted]);

  const toggle = () => {
    const v = videoRef.current;
    if (!document.pictureInPictureEnabled || !v) {
      return;
    }
    const asked = document.pictureInPictureElement
      ? document.exitPictureInPicture()
      : v.requestPictureInPicture();
    void asked.catch(() => undefined);
  };

  return { active, toggle };
}

import { useDeviceStore } from '@kromatv/ui';
import { useState } from 'react';
import { FACE_CORNERS, type FaceCorner } from '#app/features/together/room/face-corner';

const KEY = 'kroma.together.faces';

/** The corner the person keeps the faces in on this device, the top right one
 *  until they move them (PLAY-149), and what keeps another. */
export function useFaceCorner(): [FaceCorner, (corner: FaceCorner) => void] {
  const store = useDeviceStore();
  const [corner, setCorner] = useState<FaceCorner>(
    () => FACE_CORNERS.find((known) => known === store?.getItem(KEY)) ?? 'topRight',
  );
  const keep = (next: FaceCorner) => {
    setCorner(next);
    store?.setItem(KEY, next);
  };
  return [corner, keep];
}

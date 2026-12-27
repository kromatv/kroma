import { useEffect, useEffectEvent, useState } from 'react';
import type { GestureResponderHandlers } from 'react-native';
import { FaceCarry } from '#app/features/together/room/face-carry';
import {
  cornerSpot,
  type FaceClearance,
  faceRow,
  faceSize,
  NEXT_CORNER,
  nearestCorner,
  type PixelBox,
  type PixelPoint,
} from '#app/features/together/room/face-corner';
import { useFaceCorner } from '#app/features/together/room/use-face-corner.hook';

/** Where the faces stand: `at` from the top left of the picture, each `size`
 *  wide, `held` while a drag carries them. `handlers` go on the view that is
 *  dragged, and `press` on the button in it, which a drag never presses. */
interface FacePlace {
  size: number;
  at: PixelPoint;
  held: boolean;
  handlers: GestureResponderHandlers;
  press: () => void;
}

/** Keeps `count` faces in a corner of `stage`, clear of what `clear` leaves
 *  free: a drag takes them to the corner nearest to where it drops them, and a
 *  press to the next one (PLAY-149). */
export function useFacePlace(
  count: number,
  { stage, clear }: { stage: PixelBox; clear: FaceClearance },
): FacePlace {
  const [corner, keep] = useFaceCorner();
  const [by, setBy] = useState<PixelPoint | null>(null);
  const [carry] = useState(() => new FaceCarry(setBy));
  const size = faceSize(stage);
  const row = faceRow(count, size);
  const spot = cornerSpot(corner, { stage, row, clear });
  const drop = useEffectEvent(({ x, y }: PixelPoint) =>
    keep(nearestCorner({ x: spot.x + x, y: spot.y + y }, stage, row)),
  );
  useEffect(() => carry.dropsOn((at) => drop(at)), [carry]);
  const press = () => {
    if (carry.pressed()) {
      keep(NEXT_CORNER[corner]);
    }
  };
  const at = { x: spot.x + (by?.x ?? 0), y: spot.y + (by?.y ?? 0) };
  return { size, at, held: by !== null, handlers: carry.handlers, press };
}

import { useEffect, useRef, useState } from 'react';
import { PanResponder, type PanResponderGestureState } from 'react-native';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { holdCursor } from '#ui/lib/pointer/drag-cursor';

type Gesture = PanResponderGestureState;

interface SeamDrag {
  orientation: GroupOrientation;
  onBegin: () => void;
  onDrag: (delta: number, committed: boolean) => void;
}

const PRESS_SLOP = 2;
const AFTER_DRAG_MS = 300;

const nothingHeld = () => undefined;

// A press is the child's until it turns into a drag, and nothing takes a drag back.
function useResponder(
  on: Record<'start' | 'move' | 'end', (gesture: Gesture) => void> & {
    isDrag: (gesture: Gesture) => boolean;
  },
) {
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponderCapture: (_event, gesture) => on.isDrag(gesture),
      onPanResponderGrant: (_event, gesture) => on.start(gesture),
      onPanResponderMove: (_event, gesture) => on.move(gesture),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_event, gesture) => on.end(gesture),
      onPanResponderTerminate: (_event, gesture) => on.end(gesture),
    }),
  );
  return responder.panHandlers;
}

/** Drags a seam with a pointer or a finger, the page wearing the resize cursor
 *  meanwhile. `justDragged` tells the click a browser sends at the end of a
 *  drag from one somebody meant. */
export function useSeamDrag({ orientation, onBegin, onDrag }: SeamDrag) {
  const from = useRef(0);
  const movedAt = useRef(0);
  const releaseCursor = useRef<() => void>(nothingHeld);
  useEffect(() => () => releaseCursor.current(), []);

  const along = ({ dx, dy }: Gesture) => (orientation === 'horizontal' ? dx : dy);
  const isDrag = useStableCallback((gesture: Gesture) => Math.abs(along(gesture)) > PRESS_SLOP);
  const start = useStableCallback((gesture: Gesture) => {
    from.current = along(gesture);
    movedAt.current = Date.now();
    onBegin();
    releaseCursor.current = holdCursor(orientation);
  });
  const move = useStableCallback((gesture: Gesture) => {
    movedAt.current = Date.now();
    onDrag(along(gesture) - from.current, false);
  });
  const end = useStableCallback((gesture: Gesture) => {
    movedAt.current = Date.now();
    releaseCursor.current();
    releaseCursor.current = nothingHeld;
    onDrag(along(gesture) - from.current, true);
  });
  const handlers = useResponder({ isDrag, start, move, end });
  return { handlers, justDragged: () => Date.now() - movedAt.current < AFTER_DRAG_MS };
}

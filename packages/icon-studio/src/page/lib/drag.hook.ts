import { useStableCallback } from '@kromatv/ui/kit';
import { useState } from 'react';
import { type GestureResponderHandlers, PanResponder } from 'react-native';

/** Where a drag is: how far it went, and where in the view it began. */
export interface DragAt {
  dx: number;
  dy: number;
  startX: number;
  startY: number;
}

interface DragOptions {
  onStart?: (at: DragAt) => void;
  onMove: (at: DragAt) => void;
  onEnd?: () => void;
}

const always = () => true;

/** The handlers of a view that is dragged, by a mouse, a pen or a finger. */
export function useDrag({ onStart, onMove, onEnd }: DragOptions): GestureResponderHandlers {
  const started = useStableCallback((at: DragAt) => onStart?.(at));
  const moved = useStableCallback(onMove);
  const ended = useStableCallback(() => onEnd?.());
  const [pan] = useState(() => {
    let begun = { startX: 0, startY: 0 };
    return PanResponder.create({
      onStartShouldSetPanResponder: always,
      onMoveShouldSetPanResponder: always,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: ({ nativeEvent: { locationX, locationY } }) => {
        begun = { startX: locationX, startY: locationY };
        started({ ...begun, dx: 0, dy: 0 });
      },
      onPanResponderMove: (_event, { dx, dy }) => moved({ ...begun, dx, dy }),
      onPanResponderRelease: ended,
      onPanResponderTerminate: ended,
    });
  });
  return pan.panHandlers;
}

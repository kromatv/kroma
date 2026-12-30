import { type RefObject, useEffect, useState } from 'react';
import type { View } from 'react-native';
import { canHover, type HoverEvent } from '#ui/lib/pointer/use-hover.hook';
import { pressScaleOf, UNPRESSED } from '#ui/lib/press/press-dip';

interface Hovering {
  onHoverIn?: () => void;
  onHoverOut?: () => void;
}

/** Whether a pointer is over the control and holding it down, and how deep that
 *  sinks it, with the handlers that track them. The navigator path renders a
 *  plain view rather than a <Pressable>, so it has no onPressIn and leans on the
 *  pointer events react-native-web forwards. A finger is never over anything. */
export function usePointerHover(box: RefObject<View | null>, { onHoverIn, onHoverOut }: Hovering) {
  const [hovered, setHovered] = useState(false);
  const [dip, setDip] = useState(UNPRESSED);
  // A screen that gives way to another hears no pointer leave.
  useEffect(() => (hovered ? () => setHovered(false) : undefined), [hovered]);
  return {
    hovered,
    pressed: dip !== UNPRESSED,
    dip,
    onHoverIn: (event?: HoverEvent) => {
      if (!canHover(event)) {
        return;
      }
      setHovered(true);
      onHoverIn?.();
    },
    onHoverOut: (event?: HoverEvent) => {
      setDip(UNPRESSED);
      if (!canHover(event)) {
        return;
      }
      setHovered(false);
      onHoverOut?.();
    },
    onPointerDown: () => setDip(pressScaleOf(box.current)),
    onPointerUp: () => setDip(UNPRESSED),
  };
}

import { useState } from 'react';
import { canHover, type HoverEvent } from '#ui/lib/pointer/use-hover.hook';

/** Whether a pointer is over the control and holding it down, with the
 *  handlers that track both. The navigator path renders a plain view rather
 *  than a <Pressable>, so it has no onPressIn and leans on the pointer events
 *  react-native-web forwards. A finger is never over anything. */
export function usePointerHover(onHoverIn?: () => void, onHoverOut?: () => void) {
  const [hovered, setHovered] = useState(false);
  const [pointerPressed, setPointerPressed] = useState(false);
  return {
    hovered,
    pointerPressed,
    hoverIn: (event?: HoverEvent) => {
      if (!canHover(event)) {
        return;
      }
      setHovered(true);
      onHoverIn?.();
    },
    hoverOut: (event?: HoverEvent) => {
      setPointerPressed(false);
      if (!canHover(event)) {
        return;
      }
      setHovered(false);
      onHoverOut?.();
    },
    pointerDown: () => setPointerPressed(true),
    pointerUp: () => setPointerPressed(false),
  };
}

import { useState } from 'react';

/** Whether a pointer is over the control and holding it down, with the
 *  handlers that track both. The navigator path renders a plain view rather
 *  than a <Pressable>, so it has no onPressIn and leans on the pointer events
 *  react-native-web forwards. */
export function usePointerHover(onHoverIn?: () => void, onHoverOut?: () => void) {
  const [hovered, setHovered] = useState(false);
  const [pointerPressed, setPointerPressed] = useState(false);
  return {
    hovered,
    pointerPressed,
    hoverIn: () => {
      setHovered(true);
      onHoverIn?.();
    },
    hoverOut: () => {
      setHovered(false);
      setPointerPressed(false);
      onHoverOut?.();
    },
    pointerDown: () => setPointerPressed(true),
    pointerUp: () => setPointerPressed(false),
  };
}

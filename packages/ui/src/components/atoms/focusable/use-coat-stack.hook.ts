import type { StyleProp, ViewStyle } from 'react-native';
import { useFocusRing } from './focusable-paint';
import type { ControlLook } from './use-control-look.hook';

interface CoatStack {
  base: StyleProp<ViewStyle>;
  lift: StyleProp<ViewStyle>;
  hovered: boolean;
  pressed: boolean;
}

/** A control's styles in the order they cover each other, the one a recipe
 *  uses: a control the cursor is over and the remote is on is a focused control,
 *  not a doubly lit one, and a press shows on it. */
export function useCoatStack(
  { visible, animated, ring, paint }: ControlLook,
  { base, lift, hovered, pressed }: CoatStack,
): StyleProp<ViewStyle>[] {
  const outline = useFocusRing(ring.ringToken);
  return [
    base,
    hovered ? paint.hoveredStyle : null,
    visible ? paint.focusedStyle : null,
    pressed ? paint.paintedPressed : null,
    lift,
    visible && ring.showRing ? outline : null,
    animated,
  ];
}

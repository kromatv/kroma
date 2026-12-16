import { type ReactNode, useLayoutEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { type FocusRingPart, useFocusRingPart } from '#ui/lib/focus-ring/focus-ring-part';
import { useFocusRing } from './focusable-paint';

interface FocusRingProps {
  /** Draw the ring while this is true too, for a hover the tile tracks on a
   *  frame around the control: the pointer keeps it while it crosses a button
   *  laid over the art. The control's own hover already lights the ring. */
  lit?: boolean;
  /** Render onto the one child instead of adding a view, the way <Box asChild>
   *  does. */
  asChild?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

const release = () => undefined;

const UNOWNED: FocusRingPart = {
  visible: false,
  hovered: false,
  token: null,
  claim: () => release,
};

/**
 * Moves the enclosing <Focusable>'s ring onto this part: the artwork of a tile
 * rather than the artwork and its caption. Same ring, same placement, same
 * theme colour, on the part's own corner; the control stops drawing its own
 * while one is mounted. A tile has no hover fill, so the part rings under the
 * pointer as well as under the keys.
 */
function FocusRing({ lit = false, asChild, style, children }: Readonly<FocusRingProps>) {
  const { visible, hovered, token, claim } = useFocusRingPart() ?? UNOWNED;
  useLayoutEffect(() => claim(), [claim]);
  const ring = useFocusRing(token ?? 'focusLift');
  const on = token !== null && (lit || visible || hovered);
  return (
    <Box asChild={asChild} collapsable={false} style={[style, on ? ring : null]}>
      {children}
    </Box>
  );
}

export type { FocusRingProps };
export { FocusRing };

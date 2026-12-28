import { type ReactNode, useLayoutEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { type ControlPart, useControlPart } from '#ui/lib/press/control-part';
import { slotted } from '#ui/lib/parts/slot.component';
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

const UNOWNED: ControlPart = {
  visible: false,
  hovered: false,
  ringed: false,
  pressed: false,
  token: null,
  claim: () => release,
};

const isLit = ({ lit, visible, hovered, token }: ControlPart & { lit: boolean }) =>
  token !== null && (lit || visible || hovered);

/**
 * Moves the enclosing <Focusable>'s ring onto this part: the artwork of a tile
 * rather than the artwork and its caption. Same ring, same placement, same
 * theme colour, on the part's own corner; the control stops drawing its own
 * while one is mounted. A tile has no hover fill, so the part rings under the
 * pointer as well as under the keys.
 */
function FocusRing({ lit = false, asChild, style, children }: Readonly<FocusRingProps>) {
  const part = useControlPart() ?? UNOWNED;
  const { claim } = part;
  useLayoutEffect(() => claim(), [claim]);
  const ring = useFocusRing(part.token ?? 'focusLift');
  const worn = { collapsable: false, style: [style, isLit({ ...part, lit }) ? ring : null] };
  return asChild ? slotted(children, worn) : <Box {...worn}>{children}</Box>;
}

export type { FocusRingProps };
export { FocusRing };

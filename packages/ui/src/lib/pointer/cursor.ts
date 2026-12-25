// A browser gives a <button> no cursor, and React Native's `CursorValue` knows `auto` and
// `pointer` only, so both are plain style.

import type { ViewStyle } from 'react-native';
import { style } from '#ui/core';
import { motion } from '#ui/core/tokens';

/** A control the pointer can press. */
export const HAND: ViewStyle = style({ cursor: 'pointer' });

/** Stated rather than inherited: a face inside a group of controls, or a
 *  control that is disabled, would otherwise wear the group's hand. */
export const ARROW: ViewStyle = style({ cursor: 'default' });

/** How a control's colours travel between rest, hover and focus.
 *
 * Only the painted properties: the press scale is an `Animated` transform and
 * the focus ring is an outline, and both should land at once rather than ease.
 * A hover that snaps reads as a redraw; the same swap over `motion.duration.fast`
 * reads as the control answering the pointer. Web only, since that is where a
 * pointer is, and stated here because React Native has no transition of its own.
 */
export const COLOUR_MOTION: ViewStyle = style({
  transitionProperty: 'background-color, border-color, color',
  transitionDuration: `${motion.duration.fast}ms`,
  transitionTimingFunction: `cubic-bezier(${motion.bezier.out.join(', ')})`,
});

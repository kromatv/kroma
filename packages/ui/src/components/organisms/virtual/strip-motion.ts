// How a virtualised strip moves and fades, in one place for both renderers.
//
// The strip's travel and the rail's edge fades share one duration and one curve
// on purpose - they are the same gesture settling - and the curve exists twice
// only because the two renderers spell easing differently: CSS gets the bezier
// as a string, Animated as an Easing. Declared together so they can never drift
// apart.

import { style } from '#ui/core';
import { motion } from '#ui/core/tokens';
import { ease } from '#ui/lib/motion/ease';

// Short, because this is a cursor moving rather than a transition, and long
// enough to read as movement rather than a cut.
export const SETTLE_MS = motion.duration.fast;

export const EASE_CSS = ease.out.css;
export const EASE_NATIVE = ease.out.native;

// The web-only opacity transition the edge controls fade with, so they come
// and go with the pointer rather than blinking.
export const FADE = style({
  transitionProperty: 'opacity',
  transitionDuration: `${SETTLE_MS}ms`,
  transitionTimingFunction: EASE_CSS,
});

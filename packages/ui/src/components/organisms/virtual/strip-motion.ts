// How a virtualised strip moves and fades, in one place for both renderers.
//
// The strip's travel and the rail's edge fades share one duration and one curve
// on purpose: they are the same gesture settling.

import { style } from '#ui/core';
import { motion } from '#ui/core/tokens';
import { ease } from '#ui/lib/motion/ease';

// Short, because this is a cursor moving rather than a transition, and long
// enough to read as movement rather than a cut.
export const SETTLE_MS = motion.duration.fast;

// The web-only opacity transition the edge controls fade with, so they come
// and go with the pointer rather than blinking.
export const FADE = style({
  transitionProperty: 'opacity',
  transitionDuration: `${SETTLE_MS}ms`,
  transitionTimingFunction: ease.out.css,
});

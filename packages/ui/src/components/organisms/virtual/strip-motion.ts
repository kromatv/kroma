import { style } from '#ui/core';
import { motion } from '#ui/core/tokens';
import { ease } from '#ui/lib/motion/ease';

export const SETTLE_MS = motion.duration.fast;

export const FADE = style({
  transitionProperty: 'opacity',
  transitionDuration: `${SETTLE_MS}ms`,
  transitionTimingFunction: ease.out.css,
});

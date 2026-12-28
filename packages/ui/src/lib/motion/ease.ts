// `motion.bezier.*` holds control points, as the CSS generator cannot import react-native to build
// a curve.

import { Easing, type EasingFunction } from 'react-native';
import { motion } from '#ui/core/tokens';

type Curve = keyof typeof motion.bezier;

/** One curve in both dialects: `css` for react-native-web's transition props,
 * `native` for `Animated.timing({ easing })`. */
export interface Ease {
  css: string;
  native: EasingFunction;
}

function compile(points: (typeof motion.bezier)[Curve]): Ease {
  const [x1, y1, x2, y2] = points;
  return { css: `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`, native: Easing.bezier(x1, y1, x2, y2) };
}

/** The kit's easing curves. `out` is the settle every focus move and fade uses;
 * `spring` overshoots, for a press that springs back; `glide` carries a box
 * across a bar and overshoots by a hair, so a long travel never lands past
 * its target; `turn` leaves gently and lands slowly, for a picture as wide as
 * the page; `drift` barely moves, for a picture that grows while it is looked at. */
export const ease: Record<Curve, Ease> = {
  out: compile(motion.bezier.out),
  spring: compile(motion.bezier.spring),
  glide: compile(motion.bezier.glide),
  turn: compile(motion.bezier.turn),
  drift: compile(motion.bezier.drift),
};

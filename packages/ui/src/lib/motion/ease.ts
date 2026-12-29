// `motion.bezier.*` holds control points, as the CSS generator cannot import react-native to build
// a curve.

import { Easing, type EasingFunction } from 'react-native';
import { motion } from '#ui/core/tokens';

const PICTURE_CURVES = { turn: [0.45, 0.05, 0.15, 1], drift: [0.3, 0.3, 0.5, 1] } as const;

type Curve = keyof typeof motion.bezier | keyof typeof PICTURE_CURVES;
type Points = readonly [number, number, number, number];

/** One curve in both dialects: `css` for react-native-web's transition props,
 * `native` for `Animated.timing({ easing })`. */
export interface Ease {
  css: string;
  native: EasingFunction;
}

function compile(points: Points): Ease {
  const [x1, y1, x2, y2] = points;
  return { css: `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`, native: Easing.bezier(x1, y1, x2, y2) };
}

/** The kit's easing curves. `out` is the settle every focus move and fade uses;
 * `spring` overshoots, for a press that springs back; `glide` carries a box
 * across a bar and overshoots by a hair, so a long travel never lands past
 * its target; `turn` leaves gently and lands slowly, for a picture as wide as
 * the page; `drift` barely moves, for a picture that grows while it is looked at;
 * `linear` keeps one pace, for a bar that counts time. */
export const ease: Record<Curve | 'linear', Ease> = {
  out: compile(motion.bezier.out),
  spring: compile(motion.bezier.spring),
  glide: compile(motion.bezier.glide),
  turn: compile(PICTURE_CURVES.turn),
  drift: compile(PICTURE_CURVES.drift),
  linear: { css: 'linear', native: Easing.linear },
};

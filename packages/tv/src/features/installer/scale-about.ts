import type { Animated } from 'react-native';
import { WINDOW } from './types';

const STEPS = 8;

type Point = Readonly<{ x: number; y: number }>;

/** A transform that scales a layer as large as the window from `from` to `to` about `point`, always
 *  by the same factor in the same time, as `progress` goes from 0 to 1. */
export function scaleAbout(
  progress: Animated.Value,
  point: Point,
  { from, to }: Readonly<{ from: number; to: number }>,
) {
  const inputRange = Array.from({ length: STEPS + 1 }, (_, step) => step / STEPS);
  const scales = inputRange.map((at) => from * (to / from) ** at);
  const follow = (outputRange: number[]) => progress.interpolate({ inputRange, outputRange });
  return [
    { translateX: follow(scales.map((scale) => (point.x - WINDOW.width / 2) * (1 - scale))) },
    { translateY: follow(scales.map((scale) => (point.y - WINDOW.height / 2) * (1 - scale))) },
    { scale: follow(scales) },
  ];
}

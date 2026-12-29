import type { Animated } from 'react-native';

/** A value that depends on where a row of pages stands, straight between the `stops`. */
export function trackPages(
  at: Animated.Value,
  stops: readonly number[],
  valueAt: (page: number) => number,
) {
  const inputRange = [...new Set(stops)].sort((one, other) => one - other);
  return at.interpolate({ inputRange, outputRange: inputRange.map(valueAt) });
}

const NEXT_TO = 0.999;

/** Whole while any of the page at `place` can be seen, nothing once the row stands on another: a
 *  device skips a view that is not there, and draws one that is only covered. */
export function inSight(at: Animated.Value, place: number) {
  return at.interpolate({
    inputRange: [place - 1, place - NEXT_TO, place + NEXT_TO, place + 1],
    outputRange: [0, 1, 1, 0],
    extrapolate: 'clamp',
  });
}

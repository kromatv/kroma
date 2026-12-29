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

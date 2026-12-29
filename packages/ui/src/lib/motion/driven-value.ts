import { Animated } from 'react-native';

/** A value the device itself moves from the first finger on. One it takes over at its first
 *  animation has React draw every view that follows it at each move until then. */
export const drivenValue = (at: number): Animated.Value =>
  new Animated.Value(at, { useNativeDriver: true });

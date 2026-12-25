import type { StyleProp, ViewStyle } from 'react-native';
import { useEasedValue } from '#ui/lib/motion/eased-value.hook';

const SLIDE_MS = 340;

/** The sheet's transform: home when `open`, parked `by` pixels down the screen
 * when not. The result belongs on an `Animated.View`: it carries an
 * `Animated.Value`. */
export function useSheetSlide(open: boolean, by: number): StyleProp<ViewStyle> {
  const slide = useEasedValue(open ? 0 : 1, SLIDE_MS);

  // Interpolated, so a sheet measured again while parked moves without a second timing.
  return {
    transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [0, by] }) }],
  };
}

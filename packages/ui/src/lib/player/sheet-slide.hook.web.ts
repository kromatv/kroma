// A CSS transition: react-native-web has no native driver, and a JS loop would run against a
// player that is decoding video.

import type { StyleProp, ViewStyle } from 'react-native';
import { ease } from '#ui/lib/motion/ease';

const SLIDE_MS = 340;

/** The sheet's transform: home when `open`, parked `by` pixels down the screen
 * when not. Plain styles, so it rides on the `Animated.View` the native half
 * needs. */
export function useSheetSlide(open: boolean, by: number): StyleProp<ViewStyle> {
  return {
    transform: [{ translateY: open ? 0 : by }],
    transitionProperty: 'transform',
    transitionDuration: `${SLIDE_MS}ms`,
    transitionTimingFunction: ease.out.css,
    willChange: 'transform',
  } as ViewStyle;
}

import type { StyleProp, ViewStyle } from 'react-native';
import { useEasedValue } from '#ui/lib/motion/eased-value.hook';

export const RISE_MS = 420;
export const RISE_PX = 26;

export interface Rise {
  /** The art and its scrims, fading up from black. */
  veil: StyleProp<ViewStyle>;
  /** The copy, arriving a little from below. */
  copy: StyleProp<ViewStyle>;
}

/** A film does not cut to a menu: the art fades up and the copy settles into
 * it. Both belong on an `Animated.View`, since they carry an `Animated.Value`. */
export function useRise(): Rise {
  const run = useEasedValue(1, RISE_MS, 0);

  return {
    veil: { opacity: run },
    copy: {
      opacity: run,
      transform: [
        { translateY: run.interpolate({ inputRange: [0, 1], outputRange: [RISE_PX, 0] }) },
      ],
    },
  };
}

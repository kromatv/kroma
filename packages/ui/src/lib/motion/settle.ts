import { Animated } from 'react-native';
import type { Ease } from './ease';

/** Where a value stands, `null` for as long as something moves it. */
export interface Rest {
  current: number | null;
}

export interface Settling {
  to: number;
  /** No time at all jumps. */
  ms: number;
  easing: Ease;
  delay?: number;
}

/** Takes `value` to a new place on the native driver, and starts nothing when it rests there already. */
export function settle(value: Animated.Value, rest: Rest, { to, ms, easing, delay }: Settling) {
  if (rest.current === to) {
    return undefined;
  }
  if (ms === 0) {
    rest.current = to;
    value.setValue(to);
    return undefined;
  }
  rest.current = null;
  const anim = Animated.timing(value, {
    toValue: to,
    duration: ms,
    delay,
    easing: easing.native,
    useNativeDriver: true,
  });
  anim.start(({ finished }) => {
    rest.current = finished ? to : null;
  });
  return () => anim.stop();
}

import { Animated } from 'react-native';
import { WEB } from '#ui/lib/platform';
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
  /** It arrived, and was not stopped on its way. */
  onRest?: () => void;
}

/** Takes `value` to a new place on the native driver where there is one, and starts nothing when it rests there already. */
export function settle(value: Animated.Value, rest: Rest, settling: Readonly<Settling>) {
  const { to, ms, easing, delay, onRest } = settling;
  if (rest.current === to) {
    return undefined;
  }
  if (ms === 0) {
    rest.current = to;
    value.setValue(to);
    onRest?.();
    return undefined;
  }
  rest.current = null;
  const anim = Animated.timing(value, {
    toValue: to,
    duration: ms,
    delay,
    easing: easing.native,
    useNativeDriver: !WEB,
  });
  anim.start(({ finished }) => {
    rest.current = finished ? to : null;
    if (finished) {
      onRest?.();
    }
  });
  return () => anim.stop();
}

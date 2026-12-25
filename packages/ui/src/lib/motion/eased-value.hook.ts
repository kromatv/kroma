import { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import { ease } from './ease';

/** A value that starts at `from` and eases to `to`, and to each `to` after it, on the native driver. */
export function useEasedValue(to: number, ms: number, from: number = to): Animated.Value {
  const [value] = useState(() => new Animated.Value(from));
  useEffect(() => {
    const anim = Animated.timing(value, {
      toValue: to,
      duration: ms,
      easing: ease.out.native,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [to, ms, value]);
  return value;
}

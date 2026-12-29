import { useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';
import { ease } from './ease';
import { settle } from './settle';

/** A value that starts at `from` and eases to `to`, and to each `to` after it, on the native driver. */
export function useEasedValue(to: number, ms: number, from: number = to): Animated.Value {
  const [value] = useState(() => new Animated.Value(from));
  const rest = useRef<number | null>(from);
  useEffect(() => settle(value, rest, { to, ms, easing: ease.out }), [to, ms, value]);
  return value;
}

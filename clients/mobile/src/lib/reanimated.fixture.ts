import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { vi } from 'vitest';
import type { BarFade } from './bar-fade';

type Moved = (event: unknown) => void;

// Stands in for `react-native-reanimated` in every test: plain views, and
// values that draw again what reads them.
export default { ScrollView, View };
export const useAnimatedStyle = (style: () => object) => style();
export const useReducedMotion = () => false;
export const useSharedValue = (start: number) => {
  const [value, setValue] = useState(start);
  return { value, get: () => value, set: setValue };
};
export const useAnimatedScrollHandler =
  (moved: Moved) =>
  ({ nativeEvent }: { nativeEvent: unknown }) =>
    moved(nativeEvent);

export const useAnimatedReaction = <Value>(
  prepare: () => Value,
  react: (now: Value, before: Value | null) => void,
) => {
  const now = prepare();
  const before = useRef<Value | null>(null);
  useEffect(() => {
    react(now, before.current);
    before.current = now;
  });
};

const held = (value: number): SharedValue<number> => ({
  value,
  get: () => value,
  set: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  modify: vi.fn(),
});

/** A page scrolled `value` points under a bar that takes its title over after
 *  100. */
export const scrolled = (value: number): BarFade => ({ scrollY: held(value), after: 100 });

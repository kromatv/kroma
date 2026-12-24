import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { vi } from 'vitest';
import type { BarFade } from './bar-fade';

type Moved = (event: unknown) => void;

/** `react-native-reanimated` with plain views, and values that change nothing
 *  on screen when they are set. */
export const reanimatedStub = {
  default: { ScrollView, View },
  useAnimatedStyle: (style: () => object) => style(),
  useSharedValue: (value: number) => ({ value, set: vi.fn() }),
  useAnimatedScrollHandler:
    (moved: Moved) =>
    ({ nativeEvent }: { nativeEvent: unknown }) =>
      moved(nativeEvent),
};

/** The same, with values that draw again what reads them. */
export const movingStub = {
  ...reanimatedStub,
  useSharedValue: (start: number) => {
    const [value, setValue] = useState(start);
    return { value, set: setValue };
  },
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

import { Animated } from 'react-native';
import { expect, it, vi } from 'vitest';
import { ease } from './ease';
import { settle } from './settle';

it('never asks a browser for the native driver it does not have', () => {
  const timing = vi.spyOn(Animated, 'timing');

  settle(new Animated.Value(0), { current: 0 }, { to: 1, ms: 200, easing: ease.out });

  expect(timing.mock.calls.map(([, config]) => config.useNativeDriver)).toEqual([false]);
});

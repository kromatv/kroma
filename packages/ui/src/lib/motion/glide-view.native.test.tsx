import { render } from '@testing-library/react';
import { Animated } from 'react-native';
import { expect, it, vi } from 'vitest';
import { ease } from './ease';
import { GlideView } from './glide-view.component';

const view = (x: number) => <GlideView x={x} ms={300} delay={100} easing={ease.out} />;

it('waits before it leaves, and moves on nothing but what changed', () => {
  const timing = vi.spyOn(Animated, 'timing');
  const { rerender } = render(view(0));

  rerender(view(40));

  expect(
    timing.mock.calls.map(([, { toValue, delay, duration }]) => ({ toValue, delay, duration })),
  ).toEqual([{ toValue: 40, delay: 100, duration: 300 }]);
});

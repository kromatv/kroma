// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { fakeTimers, pass } from '#ui/timers.fixture';
import { useFadeRise } from './use-fade-rise.hook';

fakeTimers();

it('comes in from below each time it is shown', () => {
  const { result, rerender } = renderHook(({ shown }) => useFadeRise(shown), {
    initialProps: { shown: true },
  });
  const opacities = [result.current.style.opacity];

  pass(20);
  opacities.push(result.current.style.opacity);
  rerender({ shown: false });
  opacities.push(result.current.style.opacity);
  rerender({ shown: true });
  opacities.push(result.current.style.opacity);

  expect(opacities).toEqual([0, 1, 0, 0]);
});

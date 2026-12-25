// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { fakeTimers, pass } from '#ui/timers.fixture';
import { useMountedThroughExit } from './mounted-through-exit.hook';

fakeTimers();

it('stays mounted until its exit has played, and is back at once when shown again', () => {
  const { result, rerender } = renderHook(
    ({ shown }) => useMountedThroughExit({ shown, ms: 300 }),
    {
      initialProps: { shown: true },
    },
  );

  rerender({ shown: false });
  pass(299);
  expect(result.current).toBe(true);
  pass(1);
  expect(result.current).toBe(false);
  rerender({ shown: true });
  expect(result.current).toBe(true);
});

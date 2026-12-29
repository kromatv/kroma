// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { fakeTimers, pass } from '#ui/timers.fixture';
import { usePainted } from './painted.hook';

const TWO_FRAMES = 32;

fakeTimers();

const painted = () => renderHook(usePainted, { initialProps: { ready: true } });

it('waits until what it drew has been on screen', () => {
  const { result } = painted();

  const atOnce = result.current;
  pass(TWO_FRAMES);

  expect(atOnce).toBe(false);
  expect(result.current).toBe(true);
});

it('starts over each time there is something new to paint', () => {
  const { result, rerender } = painted();
  pass(TWO_FRAMES);

  rerender({ ready: false });
  const taken = result.current;
  rerender({ ready: true });
  const again = result.current;
  pass(TWO_FRAMES);

  expect([taken, again, result.current]).toEqual([false, false, true]);
});

it('paints nothing that was taken back before its frame', () => {
  const { result, rerender } = painted();

  rerender({ ready: false });
  pass(TWO_FRAMES);

  expect(result.current).toBe(false);
});

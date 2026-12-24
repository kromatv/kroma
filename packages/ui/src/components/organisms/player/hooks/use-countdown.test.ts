// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeTimers, pass } from '#ui/timers.fixture';
import { useCountdown } from './use-countdown.hook';

fakeTimers();

const countdown = (start: { running: boolean }) =>
  renderHook(({ running }) => useCountdown({ from: 3, running }), { initialProps: start });

describe('useCountdown', () => {
  it('drops one a second and rests at zero', () => {
    const { result } = countdown({ running: true });

    pass(1000);
    const early = result.current;
    pass(5000);

    expect(early).toBe(2);
    expect(result.current).toBe(0);
  });

  it('stays full until it runs', () => {
    const { result } = countdown({ running: false });

    pass(5000);

    expect(result.current).toBe(3);
  });

  it('is full again once stopped, and when it runs again', () => {
    const { result, rerender } = countdown({ running: true });
    pass(2000);

    rerender({ running: false });
    const stopped = result.current;
    rerender({ running: true });

    expect(stopped).toBe(3);
    expect(result.current).toBe(3);
  });
});

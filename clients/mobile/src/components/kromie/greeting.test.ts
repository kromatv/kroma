// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Act, useGreeting } from './greeting.hook';

const EATS: Act = { mood: 'joy', move: 'munch' };

function tapped(kromie: { current: ReturnType<typeof useGreeting> }) {
  act(() => kromie.current.greet());
  return kromie.current.act;
}

function later(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

describe('useGreeting', () => {
  it('eats until it is tapped, and again once it has greeted', () => {
    const { result } = renderHook(() => useGreeting(EATS));
    const alone = result.current.act;

    const met = tapped(result);
    later(4000);

    expect(alone).toEqual(EATS);
    expect(met).toEqual({ mood: 'laugh', move: 'wave' });
    expect(result.current.act).toEqual(EATS);
  });

  it('greets in another way each time, then starts over', () => {
    const { result } = renderHook(() => useGreeting(EATS));

    const moves = [1, 2, 3, 4].map(() => tapped(result).move);

    expect(moves).toEqual(['wave', 'hop', 'wiggle', 'wave']);
  });

  it('keeps greeting as long as it is tapped', () => {
    const { result } = renderHook(() => useGreeting(EATS));

    tapped(result);
    later(3000);
    tapped(result);
    later(3000);

    expect(result.current.act.move).toBe('hop');
  });
});

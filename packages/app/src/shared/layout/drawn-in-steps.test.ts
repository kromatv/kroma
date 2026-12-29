// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDrawnInSteps } from './drawn-in-steps.hook';

function nextFrame(): void {
  act(() => {
    vi.advanceTimersToNextFrame();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

describe('useDrawnInSteps', () => {
  it('draws the first parts at once, then one more a frame', () => {
    const { result } = renderHook(() => useDrawnInSteps(4, 2));
    const drawn = [result.current];

    for (let frame = 0; frame < 3; frame += 1) {
      nextFrame();
      drawn.push(result.current);
    }

    expect(drawn).toEqual([2, 3, 4, 4]);
  });

  it('draws no more parts than there are', () => {
    const { result } = renderHook(() => useDrawnInSteps(1, 2));

    expect(result.current).toBe(1);
  });

  it('goes on when more parts come', () => {
    const { result, rerender } = renderHook((count: number) => useDrawnInSteps(count, 2), {
      initialProps: 2,
    });

    rerender(4);
    const atOnce = result.current;
    nextFrame();

    expect([atOnce, result.current]).toEqual([2, 3]);
  });

  it('asks for no frame once every part is drawn, or once it is gone', () => {
    renderHook(() => useDrawnInSteps(2, 2));
    const settled = vi.getTimerCount();
    const { unmount } = renderHook(() => useDrawnInSteps(4, 2));

    unmount();

    expect([settled, vi.getTimerCount()]).toEqual([0, 0]);
  });
});

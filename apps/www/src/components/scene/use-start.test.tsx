// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SeenContext } from './seen.context';
import { useStart } from './use-start.hook';

const stop = vi.fn();
const begin = vi.fn(() => stop);

let isSeen = true;

const wrapper = ({ children }: { children: ReactNode }) => (
  <SeenContext value={isSeen}>{children}</SeenContext>
);

beforeEach(() => {
  isSeen = true;
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('useStart', () => {
  it('plays from when the scene is seen until it is not', () => {
    isSeen = false;
    const { rerender } = renderHook(() => useStart(begin), { wrapper });
    vi.runAllTimers();
    expect(begin).not.toHaveBeenCalled();

    isSeen = true;
    rerender();
    vi.runAllTimers();
    expect(begin).toHaveBeenCalledTimes(1);
    expect(stop).not.toHaveBeenCalled();
    isSeen = false;
    rerender();

    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('lets the scene be seen first', () => {
    renderHook(() => useStart(begin, 1800), { wrapper });

    vi.advanceTimersByTime(1799);
    expect(begin).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    expect(begin).toHaveBeenCalledTimes(1);
  });

  it('does not begin a film for a scene that is gone before', () => {
    const { unmount } = renderHook(() => useStart(begin, 1800), { wrapper });

    unmount();
    vi.runAllTimers();

    expect(begin).not.toHaveBeenCalled();
    expect(stop).not.toHaveBeenCalled();
  });
});

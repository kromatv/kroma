// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useOneTimer } from './use-one-timer.hook';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useOneTimer', () => {
  it('runs only what was started last', () => {
    const first = vi.fn();
    const last = vi.fn();
    const { result } = renderHook(useOneTimer);
    result.current.start(first, 100);
    vi.advanceTimersByTime(99);

    result.current.start(last, 100);
    vi.advanceTimersByTime(100);

    expect(first).not.toHaveBeenCalled();
    expect(last).toHaveBeenCalledOnce();
  });

  it('runs nothing once cleared', () => {
    const run = vi.fn();
    const { result } = renderHook(useOneTimer);
    result.current.start(run, 100);

    result.current.clear();
    vi.advanceTimersByTime(100);

    expect(run).not.toHaveBeenCalled();
  });

  it('runs nothing after the component left', () => {
    const run = vi.fn();
    const { result, unmount } = renderHook(useOneTimer);
    result.current.start(run, 100);

    unmount();
    vi.advanceTimersByTime(100);

    expect(run).not.toHaveBeenCalled();
  });
});

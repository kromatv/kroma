// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useShownLongEnough } from '#admin/features/libraries/use-shown-long-enough.hook';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

describe('keeping something on screen long enough to be seen', () => {
  it('waits the whole time it was given', async () => {
    const seen = vi.fn();
    const { result } = renderHook(() => useShownLongEnough(1200));

    const waiting = result.current().then(seen);
    await vi.advanceTimersByTimeAsync(1199);
    const early = seen.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);
    await waiting;

    expect(early).toBe(0);
    expect(seen).toHaveBeenCalledOnce();
  });

  it('leaves no timer behind when the component goes first', () => {
    const { result, unmount } = renderHook(() => useShownLongEnough(1200));
    void result.current();

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});

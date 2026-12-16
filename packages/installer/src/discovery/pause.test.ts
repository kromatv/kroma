import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pause } from './pause';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('pause', () => {
  it('resolves once the time is up', async () => {
    const waited = vi.fn();
    void pause(1_000).then(waited);

    await vi.advanceTimersByTimeAsync(999);
    const early = waited.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);

    expect([early, waited.mock.calls.length]).toEqual([0, 1]);
  });

  it('resolves at once when the signal aborts', async () => {
    const controller = new AbortController();
    const waited = pause(60_000, controller.signal);

    controller.abort();

    await expect(waited).resolves.toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });
});

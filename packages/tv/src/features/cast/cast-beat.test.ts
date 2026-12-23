import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startCastBeat } from '#tv/features/cast/cast-beat';

const BEAT_MS = 10_000;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the beat of a receiver', () => {
  it('announces at once, then ten seconds after each answer', async () => {
    const announce = vi.fn(async () => undefined);

    startCastBeat({ needed: () => true, announce });
    const atOnce = announce.mock.calls.length;
    await vi.advanceTimersByTimeAsync(BEAT_MS - 1);
    const early = announce.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);

    expect([atOnce, early]).toEqual([1, 1]);
    expect(announce).toHaveBeenCalledTimes(2);
  });

  it('tries again after an announce that failed', async () => {
    const announce = vi.fn(() => Promise.reject(new Error('offline')));

    startCastBeat({ needed: () => true, announce });
    await vi.advanceTimersByTimeAsync(BEAT_MS);

    expect(announce).toHaveBeenCalledTimes(2);
  });

  it('skips the beats that are not needed and keeps asking', async () => {
    const announce = vi.fn(async () => undefined);
    const needed = vi.fn(() => false);
    startCastBeat({ needed, announce });
    await vi.advanceTimersByTimeAsync(BEAT_MS);

    needed.mockReturnValue(true);
    await vi.advanceTimersByTimeAsync(BEAT_MS);

    expect(needed).toHaveBeenCalledTimes(3);
    expect(announce).toHaveBeenCalledOnce();
  });

  it('is over once stopped, between two beats', async () => {
    const announce = vi.fn(async () => undefined);
    const stop = startCastBeat({ needed: () => true, announce });
    await vi.advanceTimersByTimeAsync(0);

    stop();
    await vi.advanceTimersByTimeAsync(BEAT_MS * 2);

    expect(announce).toHaveBeenCalledOnce();
  });

  it('is over once stopped, with an announce on its way', async () => {
    const answers: (() => void)[] = [];
    const announce = vi.fn(() => new Promise<void>((resolve) => answers.push(resolve)));
    const stop = startCastBeat({ needed: () => true, announce });

    stop();
    answers.forEach((answer) => answer());
    await vi.advanceTimersByTimeAsync(BEAT_MS * 2);

    expect(announce).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});

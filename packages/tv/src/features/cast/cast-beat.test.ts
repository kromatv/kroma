import { beforeEach, describe, expect, it, vi } from 'vitest';
import { startCastBeat } from '#tv/features/cast/cast-beat';

const FIRST_MS = 1500;
const BEAT_MS = 10_000;

beforeEach(() => {
  vi.useFakeTimers();
});

describe('the beat of a receiver', () => {
  it('announces after a moment, then ten seconds after each answer', async () => {
    const announce = vi.fn(async () => undefined);
    const toldAfter = async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      return announce.mock.calls.length;
    };

    startCastBeat({ needed: () => true, announce });

    expect(await toldAfter(FIRST_MS - 1)).toBe(0);
    expect(await toldAfter(1)).toBe(1);
    expect(await toldAfter(BEAT_MS - 1)).toBe(1);
    expect(await toldAfter(1)).toBe(2);
  });

  it('announces nothing when the event socket made it useless meanwhile', async () => {
    const announce = vi.fn(async () => undefined);
    const needed = vi.fn(() => true);

    startCastBeat({ needed, announce });
    needed.mockReturnValue(false);
    await vi.advanceTimersByTimeAsync(FIRST_MS);

    expect(announce).not.toHaveBeenCalled();
  });

  it('tries again after an announce that failed', async () => {
    const announce = vi.fn(() => Promise.reject(new Error('offline')));

    startCastBeat({ needed: () => true, announce });
    await vi.advanceTimersByTimeAsync(FIRST_MS + BEAT_MS);

    expect(announce).toHaveBeenCalledTimes(2);
  });

  it('skips the beats that are not needed and keeps asking', async () => {
    const announce = vi.fn(async () => undefined);
    const needed = vi.fn(() => false);
    startCastBeat({ needed, announce });
    await vi.advanceTimersByTimeAsync(FIRST_MS + BEAT_MS);

    needed.mockReturnValue(true);
    await vi.advanceTimersByTimeAsync(BEAT_MS);

    expect(needed).toHaveBeenCalledTimes(3);
    expect(announce).toHaveBeenCalledOnce();
  });

  it('is over once stopped, between two beats', async () => {
    const announce = vi.fn(async () => undefined);
    const stop = startCastBeat({ needed: () => true, announce });
    await vi.advanceTimersByTimeAsync(FIRST_MS);

    stop();
    await vi.advanceTimersByTimeAsync(BEAT_MS * 2);

    expect(announce).toHaveBeenCalledOnce();
  });

  it('is over once stopped, with an announce on its way', async () => {
    const answers: (() => void)[] = [];
    const announce = vi.fn(() => new Promise<void>((resolve) => answers.push(resolve)));
    const stop = startCastBeat({ needed: () => true, announce });
    await vi.advanceTimersByTimeAsync(FIRST_MS);

    stop();
    answers.forEach((answer) => answer());
    await vi.advanceTimersByTimeAsync(BEAT_MS * 2);

    expect(announce).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});

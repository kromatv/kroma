import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const downloader = vi.hoisted(() => ({ completeHandler: vi.fn(async (_id: string) => undefined) }));
vi.mock('@kesha-antonov/react-native-background-downloader', () => downloader);

import { WakeKeeper } from './wake-keeper';

beforeEach(() => {
  vi.useFakeTimers();
  downloader.completeHandler.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the wake iOS gives a finished transfer', () => {
  it('is kept until it is released', () => {
    const wake = new WakeKeeper();
    wake.hold('a');
    const whileHeld = downloader.completeHandler.mock.calls.length;

    wake.release();

    expect(whileHeld).toBe(0);
    expect(downloader.completeHandler).toHaveBeenCalledWith('a');
  });

  it('is handed back on its own after twenty seconds', () => {
    const wake = new WakeKeeper();
    wake.hold('a');

    vi.advanceTimersByTime(20_000);

    expect(downloader.completeHandler).toHaveBeenCalledTimes(1);
  });

  it('keeps its first deadline when a second transfer ends in the same wake', () => {
    const wake = new WakeKeeper();
    wake.hold('a');
    vi.advanceTimersByTime(15_000);
    wake.hold('b');

    vi.advanceTimersByTime(5_000);

    expect(downloader.completeHandler.mock.calls).toEqual([['a']]);
  });

  it('is released once, however often it is asked', () => {
    const wake = new WakeKeeper();
    wake.hold('a');

    wake.release();
    wake.release();

    expect(downloader.completeHandler).toHaveBeenCalledTimes(1);
  });
});

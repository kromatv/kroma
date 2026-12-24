import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fadeVolume } from './volume-fade';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a volume that fades', () => {
  it('walks to its level in even steps, then says it is there once', () => {
    const levels: number[] = [];
    const onEnd = vi.fn();

    fadeVolume({ from: 0, to: 0.4, ms: 200 }, (level) => levels.push(level), onEnd);
    vi.advanceTimersByTime(1000);

    expect(levels).toEqual([0.1, 0.2, expect.closeTo(0.3), 0.4]);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('gets there in one step when the time is shorter than a step', () => {
    const levels: number[] = [];

    fadeVolume({ from: 1, to: 0, ms: 0 }, (level) => levels.push(level));
    vi.advanceTimersByTime(1000);

    expect(levels).toEqual([0]);
  });

  it('never leaves the range a player takes', () => {
    const levels: number[] = [];

    fadeVolume({ from: 0.5, to: 2, ms: 100 }, (level) => levels.push(level));
    fadeVolume({ from: 0.5, to: -2, ms: 100 }, (level) => levels.push(level));
    vi.advanceTimersByTime(100);

    expect(levels).toEqual([1, 0, 1, 0]);
  });

  it('goes no further once it is stopped, and never says it is there', () => {
    const onLevel = vi.fn();
    const onEnd = vi.fn();

    const stop = fadeVolume({ from: 0, to: 1, ms: 200 }, onLevel, onEnd);
    vi.advanceTimersByTime(50);
    stop();
    vi.advanceTimersByTime(1000);

    expect(onLevel).toHaveBeenCalledTimes(1);
    expect(onEnd).not.toHaveBeenCalled();
  });
});

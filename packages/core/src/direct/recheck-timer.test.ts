import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { later } from './recheck-timer';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a run put off', () => {
  it('happens once, after the time it was given', () => {
    const run = vi.fn();

    later(run, 1000);
    vi.advanceTimersByTime(999);
    const early = run.mock.calls.length;
    vi.advanceTimersByTime(5000);

    expect(early).toBe(0);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('never happens once called off', () => {
    const run = vi.fn();

    later(run, 1000)();
    vi.advanceTimersByTime(5000);

    expect(run).not.toHaveBeenCalled();
  });

  it('goes through the timers it is handed, and is called off with their own handle', () => {
    const timers = { setTimeout: vi.fn(() => 'handle'), clearTimeout: vi.fn() };
    const run = vi.fn();

    later(run, 1000, timers)();

    expect(timers.setTimeout).toHaveBeenCalledWith(run, 1000);
    expect(timers.clearTimeout).toHaveBeenCalledWith('handle');
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PaceMeter } from './pace-meter';

const MB = 2 ** 20;

let meter: PaceMeter;
let leave: () => void;
const drawn = vi.fn();

const at = (id: string, done: number) => meter.note(id, { done: done * MB, total: 100 * MB });

function arrive(id: string, everySecond: readonly number[]) {
  for (const done of everySecond) {
    at(id, done);
    vi.advanceTimersByTime(1000);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  drawn.mockClear();
  meter = new PaceMeter();
  leave = meter.subscribe(drawn);
});

afterEach(() => leave());

describe('the pace of the downloads', () => {
  it('is not told before two seconds of bytes', () => {
    arrive('a', [5]);

    expect(meter.read().rate).toBeNull();
    expect(meter.read().carried).toEqual({ a: { done: 5 * MB, total: 100 * MB } });
  });

  it('is told from the second one on', () => {
    arrive('a', [0, 2]);

    expect(meter.read().rate).toBe(MB);
  });

  it('is what arrives each second, not what had arrived before it looked', () => {
    arrive('a', [50, 54, 58, 62]);

    expect(meter.read().rate).toBe((12 * MB) / 4);
  });

  it('forgets what is older than ten seconds', () => {
    arrive('a', [0, 30, 60, 90]);
    arrive(
      'a',
      Array.from({ length: 12 }, (_, second) => 91 + second),
    );

    expect(meter.read().rate).toBe((9 * MB) / 10);
  });

  it('falls to nothing once no byte arrives', () => {
    arrive('a', [0, 10, 20, 30]);
    vi.advanceTimersByTime(11_000);

    expect(meter.read().rate).toBe(0);
  });

  it('is kept while the next title gets under way', () => {
    arrive('a', [0, 10, 20, 30]);
    const before = meter.read().rate;
    meter.rest();
    vi.advanceTimersByTime(30_000);
    at('b', 1);

    expect(meter.read().rate).toBe(before);
  });

  it('counts a title that starts again from its first byte', () => {
    arrive('a', [0, 10, 20]);
    arrive('a', [0, 10, 20]);

    expect(meter.read().rate).toBeCloseTo((40 * MB) / 6);
    expect(meter.read().carried['a']?.done).toBe(20 * MB);
  });

  it('forgets what was carried with the queue', () => {
    arrive('a', [0, 10]);
    meter.clear();
    vi.advanceTimersByTime(1000);

    expect(meter.read().carried).toEqual({});
  });

  it('draws nothing again while nothing moves', () => {
    arrive('a', [0, 10, 20]);
    vi.advanceTimersByTime(12_000);
    drawn.mockClear();
    vi.advanceTimersByTime(5000);

    expect(drawn).not.toHaveBeenCalled();
  });

  it('stops looking once nobody reads it', () => {
    leave();

    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps looking for the reader that stays', () => {
    const second = meter.subscribe(vi.fn());
    leave();

    expect(vi.getTimerCount()).toBe(1);
    second();
  });

  it('averages a transfer from its first byte to its end, and starts again with the next', () => {
    arrive('a', [50, 60, 60, 60, 60, 100]);
    meter.rest();
    const first = meter.average();
    arrive('b', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    meter.rest();

    expect(first).toBeCloseTo((50 * MB) / 6);
    expect(meter.average()).toBeCloseTo((9 * MB) / 10);
  });

  it('has no average for a transfer under five seconds, nor for one the network cut', () => {
    arrive('a', [0, 20, 40, 60]);
    meter.rest();
    const short = meter.average();
    arrive('b', [0, 10, 20, 30, 40, 50, 60]);
    meter.rest();
    meter.lose();

    expect([short, meter.average()]).toEqual([null, null]);
  });
});

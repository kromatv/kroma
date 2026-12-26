import { describe, expect, it } from 'vitest';
import { forecastOf } from './forecast';

const LOADS = [
  { id: 'a', size: 100 },
  { id: 'b', size: 200 },
];

describe('when the downloads are here', () => {
  it('counts each title after the ones before it', () => {
    const { titles, whole } = forecastOf(LOADS, {
      rate: 10,
      carried: { a: { done: 40, total: 120 } },
    });

    expect(titles.get('a')).toEqual({ done: 40, total: 120, seconds: 8 });
    expect(titles.get('b')).toEqual({ done: 0, total: 200, seconds: 28 });
    expect(whole).toEqual({ done: 40, total: 320, seconds: 28 });
  });

  it('counts a finished title in what is done, not in what is left', () => {
    const { whole } = forecastOf(LOADS.slice(1), {
      rate: 10,
      carried: { a: { done: 100, total: 100 } },
    });

    expect(whole).toEqual({ done: 100, total: 300, seconds: 20 });
  });

  it.each([null, 0])('tells no time at a speed of %s', (rate) => {
    const { titles, whole } = forecastOf(LOADS, { rate, carried: {} });

    expect([titles.get('a')?.seconds, whole.seconds]).toEqual([null, null]);
    expect(whole.total).toBe(300);
  });

  it('tells nothing past a title nobody knows the size of', () => {
    const { titles, whole } = forecastOf(
      [{ id: 'a', size: 100 }, { id: 'x', size: null }, ...LOADS.slice(1)],
      { rate: 10, carried: {} },
    );

    expect(titles.get('a')?.seconds).toBe(10);
    expect(titles.get('x')).toEqual({ done: 0, total: null, seconds: null });
    expect(titles.get('b')).toEqual({ done: 0, total: 200, seconds: null });
    expect(whole).toEqual({ done: 0, total: null, seconds: null });
  });

  it('never counts less than nothing left of a file larger than it was said to be', () => {
    const { titles } = forecastOf(LOADS, { rate: 10, carried: { a: { done: 130, total: null } } });

    expect(titles.get('a')).toEqual({ done: 130, total: 130, seconds: 0 });
  });
});

import { describe, expect, it } from 'vitest';
import { beginLife, count, isOver, readLife } from './life';

const MINUTE = 60_000;
const begun = beginLife(0);

describe('isOver', () => {
  it.each([
    ['a visitor silent for 15 minutes', begun, 15 * MINUTE],
    ['a page closed 2 minutes ago', { ...begun, isPageClosed: true }, 2 * MINUTE],
    ['a visit of 3 hours', { ...begun, seenAt: 180 * MINUTE }, 180 * MINUTE],
  ])('ends after %s, and not before', (_, life, end) => {
    expect(isOver(life, end - 1)).toBe(false);
    expect(isOver(life, end)).toBe(true);
  });
});

describe('count', () => {
  it('gives what was used since the last count', () => {
    const first = count(begun, { cpuSeconds: 3, sentBytes: 100 }, MINUTE);
    const second = count(first.life, { cpuSeconds: 4, sentBytes: 150 }, 3 * MINUTE);

    expect(first.usage).toEqual({ seconds: 60, cpuSeconds: 3, sentBytes: 100 });
    expect(second.usage).toEqual({ seconds: 120, cpuSeconds: 1, sentBytes: 50 });
  });

  it('takes a machine that says nothing for one that worked all the time', () => {
    const { life } = count(begun, { cpuSeconds: 3, sentBytes: 100 }, MINUTE);
    const silent = count(life, null, 2 * MINUTE);

    expect(silent.usage).toEqual({ seconds: 60, cpuSeconds: 30, sentBytes: 0 });
    expect(silent.life.counters).toEqual({ cpuSeconds: 3, sentBytes: 100 });
  });

  it('never gives money back when a counter began again', () => {
    const { life } = count(begun, { cpuSeconds: 3, sentBytes: 100 }, MINUTE);

    expect(count(life, { cpuSeconds: 1, sentBytes: 10 }, MINUTE).usage).toEqual({
      seconds: 0,
      cpuSeconds: 0,
      sentBytes: 0,
    });
  });
});

describe('readLife', () => {
  it('reads a life it wrote, and nothing else', () => {
    expect(readLife(begun)).toEqual(begun);
    expect(readLife({ seenAt: 1 })).toBeNull();
  });
});

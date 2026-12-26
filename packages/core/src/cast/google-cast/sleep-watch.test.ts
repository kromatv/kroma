import { describe, expect, it } from 'vitest';
import type { Playhead } from './casting';
import { SleepWatch } from './sleep-watch';

const MINUTE = 60_000;

type Known = Pick<Playhead, 'positionMs' | 'playing'>;

function asleepAt(known: Known) {
  let now = 0;
  const watch = new SleepWatch(() => now);
  const last = { ...known, at: 0 };
  const wakeAfter = (ms: number) => {
    now += ms;
    watch.look(last);
  };
  const report = (heard: Known) => watch.hear({ ...heard, at: now });
  const pass = (ms: number) => {
    now += ms;
  };
  return { watch, last, wakeAfter, report, pass };
}

describe('a sender that sleeps', () => {
  it('knows where the title is while it looks often enough', () => {
    const { watch, wakeAfter } = asleepAt({ positionMs: 0, playing: true });

    wakeAfter(MINUTE);
    wakeAfter(MINUTE);

    expect(watch.isLost).toBe(false);
  });

  it('has lost the title after a longer sleep', () => {
    const { watch, wakeAfter } = asleepAt({ positionMs: 0, playing: true });

    wakeAfter(40 * MINUTE);

    expect(watch.isLost).toBe(true);
  });

  it('loses nothing when it knew of no title', () => {
    const { watch, pass } = asleepAt({ positionMs: 0, playing: true });

    pass(40 * MINUTE);
    watch.look(null);

    expect(watch.isLost).toBe(false);
  });

  it('is not fooled by the report it fell asleep with', () => {
    const { watch, wakeAfter, report } = asleepAt({ positionMs: 5 * MINUTE, playing: true });
    wakeAfter(40 * MINUTE);

    report({ positionMs: 5 * MINUTE, playing: true });

    expect(watch.isLost).toBe(true);
  });

  it('finds the title again in a report that moved on with the clock', () => {
    const { watch, wakeAfter, report } = asleepAt({ positionMs: 5 * MINUTE, playing: true });
    wakeAfter(40 * MINUTE);
    report({ positionMs: 5 * MINUTE, playing: true });

    report({ positionMs: 44 * MINUTE, playing: true });

    expect(watch.isLost).toBe(false);
  });

  it('believes any report on a title it left paused', () => {
    const { watch, wakeAfter, report } = asleepAt({ positionMs: 5 * MINUTE, playing: false });
    wakeAfter(40 * MINUTE);

    report({ positionMs: 5 * MINUTE, playing: false });

    expect(watch.isLost).toBe(false);
  });

  it('knows the title again once the TV took an order, however long ago it looked', () => {
    const { watch, last, pass } = asleepAt({ positionMs: 5 * MINUTE, playing: true });
    pass(40 * MINUTE);

    watch.answered();
    watch.look(last);

    expect(watch.isLost).toBe(false);
  });
});

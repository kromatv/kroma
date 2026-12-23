import { describe, expect, it } from 'vitest';
import { type Burst, nextBurst } from './seek-burst';

const NOW = 1_000_000;

const FILM = { cur: 100, dur: 7200, now: NOW };

const RUN: Burst = {
  origin: 100,
  target: 400,
  startedAt: NOW - 1000,
  lastAt: NOW - 100,
  dir: 1,
  rate: 1,
};

const hold = (over: Partial<Parameters<typeof nextBurst>[1]> = {}) =>
  ({ ...FILM, dir: 1, press: 'hold', ...over }) as const;

describe('nextBurst', () => {
  it('starts from the playhead, one step away', () => {
    const burst = nextBurst(null, hold({ dir: -1 }));

    expect(burst).toEqual({
      origin: 100,
      target: 90,
      startedAt: NOW,
      lastAt: NOW,
      dir: -1,
      rate: 1,
    });
  });

  it('ramps with how long the key has been held', () => {
    const burst = nextBurst(RUN, hold());

    expect(burst).toEqual({ ...RUN, target: 400 + 480 * 0.1, lastAt: NOW, rate: 4 });
  });

  it('stops climbing at the fastest pace', () => {
    const burst = nextBurst({ ...RUN, startedAt: NOW - 60_000 }, hold());

    expect(burst.target).toBe(400 + 1800 * 0.1);
    expect(burst.rate).toBe(15);
  });

  it('counts a stalled frame as a quarter of a second at most', () => {
    const burst = nextBurst({ ...RUN, startedAt: NOW - 300, lastAt: NOW - 300 }, hold());

    expect(burst.target).toBeCloseTo(400 + 120 * 4 ** 0.3 * 0.25, 9);
  });

  it.each([
    ['a tap', hold({ press: 'tap' }), 410],
    ['the other way', hold({ dir: -1 }), 390],
    ['a press 301 ms after the last', hold({ now: NOW + 201 }), 410],
  ])('moves one step from the cursor for %s, and starts the ramp over', (_, press, target) => {
    const burst = nextBurst(RUN, press);

    expect(burst).toMatchObject({ origin: 100, target, startedAt: press.now, rate: 1 });
  });

  it('goes on from the start of the film once a run is back at it', () => {
    const back = { ...RUN, origin: 0, target: 0 };

    expect(nextBurst(back, hold({ press: 'tap' }))).toMatchObject({ origin: 0, target: 10 });
  });

  it('never shows less than the starting pace, on a clock set back in the middle of a hold', () => {
    const burst = nextBurst(RUN, hold({ now: RUN.startedAt - 5000 }));

    expect(burst.rate).toBe(1);
  });

  it('stops a second before the end, and at the start', () => {
    expect(nextBurst(null, hold({ cur: 7195 })).target).toBe(7199);
    expect(nextBurst(null, hold({ cur: 3, dir: -1 })).target).toBe(0);
  });

  it('goes on past a runtime it does not know', () => {
    expect(nextBurst(null, hold({ dur: 0 })).target).toBe(110);
    expect(nextBurst(null, hold({ dur: 1 })).target).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import { handAfterThrow } from './juggle';
import { type Place, type Tossed, toss } from './toss';

const WAITS: Place = [1, 1.2, -0.5];

const at = (item: number, count: number, seconds: number): Tossed =>
  toss({ item, count, waits: WAITS }, seconds);

const farBetween = (a: Place, b: Place) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const instants = (seconds: number) =>
  Array.from({ length: Math.round(seconds * 60) }, (_, frame) => frame / 60);

describe('toss', () => {
  it.each([1, 2, 3, 4, 5, 13])('never makes one of %i things jump', (count) => {
    const steps = instants(4 * count + 4).flatMap((time) =>
      Array.from({ length: count }, (_, item) =>
        farBetween(at(item, count, time).at, at(item, count, time + 1 / 60).at),
      ),
    );

    expect(Math.max(...steps)).toBeLessThan(0.07);
  });

  it('juggles three of many, whatever the instant', () => {
    const juggled = instants(30).map(
      (time) =>
        Array.from({ length: 13 }, (_, item) => at(item, 13, time)).filter((one) => one.juggled)
          .length,
    );

    expect(Math.min(...juggled)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...juggled)).toBeLessThanOrEqual(4);
  });

  it('never leaves two of them in one hand', () => {
    const nearest = instants(30).map((time) => {
      const places = Array.from({ length: 5 }, (_, item) => at(item, 5, time))
        .filter((one) => one.juggled)
        .map((one) => one.at);
      return Math.min(
        ...places.flatMap((a, index) => places.slice(index + 1).map((b) => farBetween(a, b))),
      );
    });

    expect(Math.min(...nearest)).toBeGreaterThan(0.09);
  });

  it('gives every one its turn, then lets it wait', () => {
    const waited = Array.from(
      { length: 13 },
      (_, item) =>
        instants(26).filter((time) => farBetween(at(item, 13, time).at, WAITS) < 1e-9).length / 60,
    );

    for (const seconds of waited) {
      expect(seconds).toBeCloseTo(26 - (9 + 3 + 3 + 0.72) / 2, 1);
    }
  });

  it('starts a throw from the left hand on an even beat', () => {
    const [x, y] = handAfterThrow(0);

    const start = at(0, 3, 0).at;

    expect(start[0]).toBeCloseTo(x, 5);
    expect(start[1]).toBeCloseTo(y + 0.115, 5);
    expect(at(1, 3, 0.5).at[0]).toBeCloseTo(-x, 5);
  });
});

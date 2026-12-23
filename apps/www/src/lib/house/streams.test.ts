import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { byTheBench } from './bench';
import { SPEED } from './flow';
import { OUTSIDE, type Spot } from './plan';
import { streamsOf } from './streams';
import { wayThroughTheAir, wayTo } from './ways';

const NOWHERE = new Vector3(99, 99, 99);

const SCREENS = ['television', 'tablet', 'laptop', 'phone'] as const;

describe('wayTo', () => {
  it.each(SCREENS)('goes from the server to the %s without a gap', (screen) => {
    const { curves } = wayTo(screen);

    for (const [index, curve] of curves.slice(1).entries()) {
      expect(curve.getPoint(0).distanceTo(curves[index]?.getPoint(1) ?? NOWHERE)).toBeCloseTo(0);
    }
    expect(curves[0]?.getPoint(0).y).toBeCloseTo(1.21);
  });

  it.each(SCREENS)('has no sharp corner on its way to the %s', (screen) => {
    const { curves } = wayTo(screen);

    const turns = curves
      .slice(1)
      .map((curve, index) => curve.getTangent(0).dot(curves[index]?.getTangent(1) ?? NOWHERE));

    const [slack, ...corners] = turns.reverse();
    expect(Math.min(...corners)).toBeGreaterThan(0.999);
    expect(slack).toBeGreaterThan(-0.01);
  });

  it('rounds its corners within a hand of them', () => {
    const [straight, corner] = wayTo('television').curves;

    expect(straight?.getPoint(1).y).toBeCloseTo(1.64, 5);
    expect(corner?.getPoint(1).x).toBeCloseTo(1.92, 5);
  });
});

describe('wayThroughTheAir', () => {
  it('leaves the house going up, and comes down into the hand', () => {
    const way = wayThroughTheAir([6, 0.5, 2], 'wide');

    expect(way.getPoint(0).toArray()).toEqual([4.2, 1.72, 0.95]);
    expect(way.v1.y).toBeCloseTo(3.17, 5);
    expect(way.v2.y).toBeCloseTo(3.87, 5);
    expect(way.v1.x).toBeLessThan(way.v2.x);
    expect(way.getTangent(1).y).toBeLessThan(-0.9);
  });
});

describe('streamsOf', () => {
  it.each(['wide', 'tall'] as const)('reaches the phone outside a %s house', (shape) => {
    const phone = streamsOf(shape).at(-1);

    const end = phone?.path.getPoint(1);

    const [x, y, z] = byTheBench(OUTSIDE.at, shape);
    expect(Math.hypot((end?.x ?? 0) - x, (end?.y ?? 0) - y, (end?.z ?? 0) - z)).toBeLessThan(1.2);
  });

  it.each(['wide', 'tall'] as const)(
    'ends in the hand that holds the phone, by a %s house',
    (shape) => {
      const { at, size } = OUTSIDE;
      const phone: Spot = [at[0] + 0.36 * size, at[1] + 0.42 * size, at[2] + 0.16 * size];

      const end = streamsOf(shape).at(-1)?.path.getPoint(1);

      expect(end?.distanceTo(new Vector3(...byTheBench(phone, shape)))).toBeCloseTo(0, 5);
    },
  );

  it('sends the first parcels at different moments, in the colour of their screen', () => {
    const streams = streamsOf('wide');

    const ahead = streams.map(({ travelled, long }) => travelled - long);

    expect(ahead.map((metres) => Number(metres.toFixed(2)))).toEqual([0, 0.55, 1.05, 0.3]);
    expect(new Set(streams.map(({ color }) => color.getHex())).size).toBe(4);
  });

  it('goes on by as much as the time that passed, and hides the parcels it does not need', () => {
    const [stream] = streamsOf('wide');
    const before = stream?.travelled ?? 0;

    stream?.step(2);

    expect((stream?.travelled ?? 0) - before).toBeCloseTo(2 * SPEED, 5);
    expect(stream?.parcels.at(-1)?.w).toBe(0);
  });

  it('keeps every parcel on its way, and none brighter than it can be', () => {
    const [stream] = streamsOf('wide');
    stream?.step(3);
    const lit = stream?.parcels.filter(({ w }) => w > 0) ?? [];

    expect(lit.length).toBeGreaterThan(1);
    for (const { x, y, z, w } of lit) {
      const way = stream?.path.getSpacedPoints(400) ?? [];
      const away = way.map((point) => point.distanceTo(new Vector3(x, y, z)));
      expect(Math.min(...away)).toBeLessThan(0.02);
      expect(w).toBeLessThanOrEqual(1);
    }
  });

  it('greets a parcel when it arrives', () => {
    const [stream] = streamsOf('wide');
    stream?.step(0);

    expect(stream?.welcome).toBe(1);
  });
});

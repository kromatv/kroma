import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { byTheBench } from './bench';
import { OUTSIDE } from './plan';
import { streamsOf } from './streams';
import { wayTo } from './ways';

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
});

describe('streamsOf', () => {
  it.each(['wide', 'tall'] as const)('reaches the phone outside a %s house', (shape) => {
    const phone = streamsOf(shape).at(-1);

    const end = phone?.path.getPoint(1);

    const [x, y, z] = byTheBench(OUTSIDE.at, shape);
    expect(Math.hypot((end?.x ?? 0) - x, (end?.y ?? 0) - y, (end?.z ?? 0) - z)).toBeLessThan(1.2);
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

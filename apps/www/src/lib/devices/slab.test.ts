import { describe, expect, it } from 'vitest';
import { frameOf, plateOf } from './outline';
import { slabOf } from './slab';

const OUTLINE = { wide: 0.6, tall: 0.4, round: 0.05 };

function sizeOf(points: readonly { x: number; y: number }[]) {
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
}

describe('plateOf', () => {
  it('is as wide and as tall as its outline, with round corners', () => {
    const points = plateOf(OUTLINE).getPoints(12);

    const [wide, tall] = sizeOf(points);

    expect(wide).toBeCloseTo(0.6, 5);
    expect(tall).toBeCloseTo(0.4, 5);
    expect(points.some(({ x, y }) => Math.abs(x) > 0.29 && Math.abs(y) > 0.19)).toBe(false);
  });
});

describe('frameOf', () => {
  it('has a hole that leaves the same border everywhere', () => {
    const [hole] = frameOf(OUTLINE, 0.02).holes;

    const [wide, tall] = sizeOf(hole?.getPoints(12) ?? []);

    expect(wide).toBeCloseTo(0.56, 5);
    expect(tall).toBeCloseTo(0.36, 5);
  });
});

describe('slabOf', () => {
  it('has its back at 0, and its soft edge inside its outline', () => {
    const slab = slabOf(OUTLINE, 0.02);
    slab.computeBoundingBox();

    const { min, max } = slab.boundingBox ?? expect.unreachable('it has no size');

    expect([min.x, max.x, min.y, max.y]).toEqual(
      [-0.3, 0.3, -0.2, 0.2].map((x) => expect.closeTo(x, 5)),
    );
    expect([min.z, max.z]).toEqual([expect.closeTo(0, 5), expect.closeTo(0.02, 5)]);
  });
});

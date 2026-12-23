import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bladeOfTheRing } from './blade';

function cornersOf(blade: number): Vector3[] {
  const places = bladeOfTheRing(blade).getAttribute('position');
  return Array.from({ length: places.count }, (_, at) =>
    new Vector3().fromBufferAttribute(places, at),
  );
}

describe('bladeOfTheRing', () => {
  it('goes from the hole to the rim', () => {
    const away = cornersOf(0).map(({ x, y }) => Math.hypot(x, y));

    expect(Math.min(...away)).toBeCloseTo(0.17);
    expect(Math.max(...away)).toBeCloseTo(0.5);
  });

  it('starts at the top, and each goes on where the one before it ended', () => {
    const [first, second] = [cornersOf(0), cornersOf(1)];

    expect(first.every(({ x }) => x > 0)).toBe(true);
    expect(first.at(-1)?.distanceTo(second[40] ?? new Vector3())).toBeLessThan(0.02);
  });

  it('faces the reader', () => {
    const blade = bladeOfTheRing(2);
    const normal = blade.getAttribute('normal');

    expect(normal.getZ(20)).toBeGreaterThan(0.9);
  });
});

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
    expect(first.at(-1)?.distanceTo(second[24] ?? new Vector3())).toBeLessThan(0.02);
  });

  it('leaves the same small space to the next one, from the hole to the rim', () => {
    const [first, second] = [cornersOf(0), cornersOf(1)];

    const spaces = [0, 12, 24].map((across) =>
      first.at(across - 25)?.distanceTo(second[across] ?? new Vector3()),
    );

    for (const space of spaces) {
      expect(space).toBeCloseTo(0.006, 4);
    }
  });

  it('is thickest half way, and closed from one end to the other', () => {
    const corners = cornersOf(3);
    const faces = bladeOfTheRing(3).getIndex();

    expect(corners).toHaveLength(17 * 25);
    expect(corners[12]?.z).toBeCloseTo(0.075, 5);
    expect(new Set(faces?.array).size).toBe(corners.length);
    expect(faces?.count).toBe(16 * 24 * 6);
  });

  it('faces the reader', () => {
    const normal = bladeOfTheRing(2).getAttribute('normal');

    const turned = Array.from({ length: normal.count }, (_, at) => normal.getZ(at));

    expect(normal.getZ(12)).toBeGreaterThan(0.9);
    expect(Math.min(...turned)).toBeGreaterThan(-0.001);
  });
});

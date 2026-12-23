// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { lettersOfTheLogo } from './letters';

const boxOf = ({ geometry }: ReturnType<typeof lettersOfTheLogo>[number]) => {
  geometry.computeBoundingBox();
  return geometry.boundingBox;
};

describe('lettersOfTheLogo', () => {
  const letters = lettersOfTheLogo();

  it('has two letters on each side of the ring', () => {
    const places = letters.map(({ across }) => across);

    expect(places).toHaveLength(4);
    expect(places.filter((across) => across < 0)).toHaveLength(2);
  });

  it('stands them all on the ground, as tall as each other', () => {
    for (const box of letters.map(boxOf)) {
      expect(box?.min.y).toBeCloseTo(0, 4);
      expect(box?.max.y).toBeCloseTo(0.499, 3);
      expect(box?.min.x).toBeCloseTo(-(box?.max.x ?? 0), 5);
    }
  });

  it('leaves the faces of a letter flat', () => {
    const [letter] = letters;
    const normal = letter?.geometry.getAttribute('normal');

    expect([normal?.getX(0), normal?.getY(0), Math.abs(normal?.getZ(0) ?? 0)]).toEqual([0, 0, 1]);
  });
});

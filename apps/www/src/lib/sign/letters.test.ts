// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { lettersOfTheLogo } from './letters';

const boxOf = (letter: ReturnType<typeof lettersOfTheLogo>[number]) => {
  letter.computeBoundingBox();
  return letter.boundingBox ?? expect.unreachable('a letter with nothing in it');
};

describe('lettersOfTheLogo', () => {
  const letters = lettersOfTheLogo();

  it('has two letters on each side of the ring, and room for the ring', () => {
    const edges = letters.map(boxOf).map(({ min, max }) => [min.x, max.x].map((x) => x.toFixed(2)));

    expect(edges).toEqual([
      ['-1.27', '-0.56'],
      ['-2.09', '-1.36'],
      ['0.60', '1.58'],
      ['1.66', '2.48'],
    ]);
  });

  it('makes them all as tall as each other', () => {
    for (const box of letters.map(boxOf)) {
      expect(box.max.y - box.min.y).toBeCloseTo(0.792, 3);
    }
  });

  it('leaves the faces of a letter flat, apart from its edge', () => {
    const [letter] = letters;
    const normal = letter?.getAttribute('normal');

    expect([normal?.getX(0), normal?.getY(0), Math.abs(normal?.getZ(0) ?? 0)]).toEqual([0, 0, 1]);
    expect(letter?.groups.map(({ materialIndex }) => materialIndex)).toEqual([0, 1]);
  });
});

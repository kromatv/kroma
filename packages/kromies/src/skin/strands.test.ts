import { describe, expect, it } from 'vitest';
import { strands } from './strands';

const SIDE = 256;

function plush(): number[] {
  return Array.from(strands().image.data ?? []);
}

function jumpBetween(columns: readonly [number, number]): number {
  const pixels = plush();
  const [one, other] = columns.map((x) =>
    Array.from({ length: SIDE }, (_, y) => pixels[4 * (y * SIDE + x)] ?? Number.NaN),
  );
  const jumps = one?.map((near, y) => Math.abs(near - (other?.[y] ?? Number.NaN))) ?? [];
  return jumps.reduce((sum, jump) => sum + jump, 0) / SIDE;
}

describe('strands', () => {
  it('repeats without a seam', () => {
    const [inside, atTheSeam] = [jumpBetween([127, 128]), jumpBetween([255, 0])];

    expect(atTheSeam).toBeLessThan(1.5 * inside);
  });

  it('grows no fibre shorter than half of the fur, or nearly', () => {
    const lengths = plush().filter((_, index) => index % 4 === 1);

    expect(Math.min(...new Set(lengths))).toBeGreaterThanOrEqual(115);
    expect(Math.max(...new Set(lengths))).toBeGreaterThan(250);
  });

  it('is the same for every Kromie', () => {
    expect(strands()).toBe(strands());
  });
});

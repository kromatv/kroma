import { describe, expect, it } from 'vitest';
import { Pointing } from './pointing';

describe('Pointing', () => {
  it('comes to where the reader points, little by little', () => {
    const pointing = new Pointing();
    pointing.point(1, 0);

    expect(pointing.step(0.1).x).toBeCloseTo(0.259, 3);
    expect(pointing.step(100)).toMatchObject({ x: 1, y: 1 });
  });

  it('is in the middle until they do', () => {
    expect(new Pointing().step(1)).toMatchObject({ x: 0, y: 0 });
  });
});

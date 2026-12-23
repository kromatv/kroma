import { describe, expect, it } from 'vitest';
import { placesIn } from './plan';

describe('placesIn', () => {
  it('puts everyone beside each other in a wide picture', () => {
    expect(placesIn('wide').map(([x]) => x)).toEqual(
      [-1.35, -0.45, 0.45, 1.35].map((x) => expect.closeTo(x, 5)),
    );
  });

  it('puts two above two in a tall one', () => {
    expect(placesIn('tall')).toEqual([
      [-0.51, 0.95, 0],
      [0.51, 0.95, 0],
      [-0.51, 0, 0],
      [0.51, 0, 0],
    ]);
  });
});

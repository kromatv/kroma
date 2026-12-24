import { describe, expect, it } from 'vitest';
import { FRAMINGS, PLACES, STEP } from './family';

describe.each(['wide', 'tall'] as const)('the family on a %s stage', (shape) => {
  const places = PLACES[shape];

  it('has a step for each of the six, and all of them in the picture', () => {
    const farthest = Math.max(...places.map(([x]) => Math.abs(x)));

    expect(places).toHaveLength(6);
    expect(farthest + STEP.radius).toBeLessThan(FRAMINGS[shape].across / 2);
  });

  it('never puts one step inside another', () => {
    const near = places.flatMap(([x, , z], at) =>
      places.slice(at + 1).map(([other, , behind]) => Math.hypot(x - other, z - behind)),
    );

    expect(Math.min(...near)).toBeGreaterThanOrEqual(2 * STEP.radius);
  });
});

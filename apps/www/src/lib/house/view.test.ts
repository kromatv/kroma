import { describe, expect, it } from 'vitest';
import { aspectOf, shapeOf, viewOf } from './view';

const STRAIGHT = { yaw: 0, pitch: 0 };

const awayAt = (aspect: number) => {
  const { from, at } = viewOf(aspect, STRAIGHT);
  return from.distanceTo(at);
};

describe('viewOf', () => {
  it('puts the bench before the house in a tall picture', () => {
    expect(shapeOf(aspectOf('wide'))).toBe('wide');
    expect(shapeOf(aspectOf('tall'))).toBe('tall');
  });

  it('steps back until the whole house is in the picture', () => {
    expect(awayAt(1.3)).toBeGreaterThan(awayAt(aspectOf('wide')));
    expect(awayAt(4)).toBeCloseTo(awayAt(aspectOf('wide')));
  });

  it('walks around the house and does not come nearer', () => {
    const turned = viewOf(2, { yaw: 20, pitch: 3 });

    expect(turned.from.distanceTo(turned.at)).toBeCloseTo(awayAt(2));
    expect(turned.from.x).toBeGreaterThan(viewOf(2, STRAIGHT).from.x);
  });
});

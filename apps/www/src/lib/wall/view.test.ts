import { afterEach, describe, expect, it } from 'vitest';
import { Pointing } from '#site/lib/scene/pointing';
import { TIME } from '#site/lib/scene/time';
import { FIELD_OF_VIEW, SIGN, TELEVISION, wallView } from './view';

const still = new Pointing();
const PER_METRE = 2 * Math.tan((FIELD_OF_VIEW * Math.PI) / 360);

const wideAt = (aspect: number) => {
  const { from } = wallView(SIGN, aspect, still);
  return from.z * PER_METRE * aspect;
};

afterEach(() => {
  TIME.value = 0;
});

describe('wallView', () => {
  it('shows the whole name on a phone, and more of the wall on a computer', () => {
    expect(wideAt(0.46)).toBeCloseTo(5.4);
    expect(wideAt(1.6)).toBeCloseTo(8.4);
    expect(wideAt(2.4)).toBeCloseTo(12.6);
  });

  it('looks under the name, where the words are', () => {
    const { at } = wallView(SIGN, 1.6, still);

    expect(at.x).toBeCloseTo(0.197);
    expect(at.y).toBeCloseTo(-0.525);
    expect(wallView(TELEVISION, 1.6, still).at.y).toBeCloseTo(0);
  });

  it('leans after the pointer, and a little on its own', () => {
    const pointing = new Pointing();
    pointing.point(1, 0);
    pointing.step(100);

    const { x, y } = wallView(TELEVISION, 1.6, pointing).from.clone();
    TIME.value = 4;

    expect(x).toBeGreaterThan(0.4);
    expect(y).toBeGreaterThan(0.1);
    expect(wallView(TELEVISION, 1.6, still).from.x).toBeGreaterThan(0.1);
  });
});

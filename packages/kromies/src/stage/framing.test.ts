import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { placeOf, SPACING, viewOf } from './framing';

const BODY = new Box3(new Vector3(-0.4, 0, -0.1), new Vector3(0.4, 0.6, 0.1));
const WITH_A_LAPTOP = new Box3(new Vector3(-0.4, 0, -0.1), new Vector3(0.7, 0.6, 0.1));

describe('placeOf', () => {
  it('puts one Kromie in the middle', () => {
    expect(placeOf(0, 1)).toBe(0);
  });

  it('puts three side by side round the middle', () => {
    expect([0, 1, 2].map((index) => placeOf(index, 3))).toEqual([-SPACING, 0, SPACING]);
  });
});

describe('viewOf', () => {
  it('looks at the middle of what is on the stage, from left to right', () => {
    const { at, from } = viewOf(WITH_A_LAPTOP, 1);

    expect(at.x).toBeCloseTo(0.15, 5);
    expect(from.x).toBeCloseTo(0.15, 5);
  });

  it('looks down a little, so that the ground can be seen', () => {
    const { at, from } = viewOf(BODY, 1);

    expect(from.y).toBeGreaterThan(at.y);
  });

  it('steps back for what is wide', () => {
    expect(viewOf(WITH_A_LAPTOP, 1).from.z).toBeGreaterThan(viewOf(BODY, 1).from.z);
  });

  it('does not come closer in a wider picture once the height fills it', () => {
    expect(viewOf(BODY, 2)).toEqual(viewOf(BODY, 4));
  });
});

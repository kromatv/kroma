import { describe, expect, it } from 'vitest';
import { carrying } from './carry';
import { CARRYING, hanging, mirrored, stanceOf } from './pose';

const RESTING = stanceOf({ aims: hanging(), tilt: 6, long: [1.4, 1.6], round: [0.5, 0.7] });

describe('carrying', () => {
  it('puts the left arm round something, and leaves the right one alone', () => {
    const { aims, long, round } = carrying(RESTING, 'left');

    expect(aims.armL).toEqual(CARRYING.armL);
    expect(aims.armR).toEqual(RESTING.aims.armR);
    expect(long).toEqual([1, 1.6]);
    expect(round).toEqual([0, 0.7]);
  });

  it('does the same on the other side for the right one', () => {
    const { aims, long, round } = carrying(RESTING, 'right');

    expect(aims.foreR).toEqual(mirrored(CARRYING.foreL));
    expect(aims.foreL).toEqual(RESTING.aims.foreL);
    expect(long).toEqual([1.4, 1]);
    expect(round).toEqual([0.5, 0]);
  });

  it('brings both hands before the face, and keeps the lean of the body', () => {
    const { tilt, round } = carrying(RESTING, 'both');

    expect(tilt).toBe(6);
    expect(round).toEqual([1, 1]);
  });
});

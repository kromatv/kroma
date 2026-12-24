import { describe, expect, it } from 'vitest';
import { blendStances } from './blend';
import { arms, hanging, mirrored, stanceOf } from './pose';

const FAR = {
  aims: arms([1, 1, 1], [1, 1, 0]),
  long: [3, 2],
  round: [1, 0],
  nod: 1,
  turn: 2,
  tilt: 3,
  shift: 4,
  rise: 5,
  stretch: 6,
  eyes: 0,
  look: [1, -1],
  feet: { footL: { lift: 7, toes: 8, ahead: 1 }, footR: { lift: 9, toes: 10, ahead: 0 } },
} as const;

describe('stanceOf', () => {
  it('leaves at rest what the pose does not say', () => {
    const aims = hanging();
    const lifted = { lift: 0.02, toes: 5 };

    const stance = stanceOf({ aims, tilt: 4, feet: { footL: lifted } });

    expect(stance).toEqual({
      aims,
      long: [1, 1],
      round: [0, 0],
      nod: 0,
      turn: 0,
      tilt: 4,
      shift: 0,
      rise: 0,
      stretch: 1,
      eyes: 1,
      look: [0, 0],
      feet: { footL: lifted, footR: { lift: 0, toes: 0 } },
    });
  });
});

describe('hanging', () => {
  it('is the same on both sides', () => {
    const { armL, foreL, armR, foreR } = hanging();

    expect(armR).toEqual(mirrored(armL));
    expect(foreR).toEqual(mirrored(foreL));
  });

  it('swings both arms to the same side, the hands further', () => {
    const [still, swung] = [hanging(), hanging(0.1)];

    const moved = [
      swung.armL[0] - still.armL[0],
      swung.armR[0] - still.armR[0],
      swung.foreL[0] - still.foreL[0],
      swung.foreR[0] - still.foreR[0],
    ].map((far) => far.toFixed(4));

    expect(moved).toEqual(['0.1000', '0.1000', '0.1400', '0.1400']);
  });
});

describe('blendStances', () => {
  it('starts at one stance and ends at the other', () => {
    const near = stanceOf({ aims: hanging() });

    expect(blendStances(near, FAR, 0).aims).toEqual(near.aims);
    expect(blendStances(near, FAR, 1).feet).toEqual(FAR.feet);
  });

  it('is between the two on the way', () => {
    const near = stanceOf({ aims: arms([0.5, 0, 0], [0.5, 0, 0]) });

    const between = blendStances(near, FAR, 0.5);

    expect(between).toEqual({
      aims: arms([0.75, 0.5, 0.5], [0.75, 0.5, 0]),
      long: [2, 1.5],
      round: [0.5, 0],
      nod: 0.5,
      turn: 1,
      tilt: 1.5,
      shift: 2,
      rise: 2.5,
      stretch: 3.5,
      eyes: 0.5,
      look: [0.5, -0.5],
      feet: {
        footL: { lift: 3.5, toes: 4, ahead: 0.5 },
        footR: { lift: 4.5, toes: 5, ahead: 0 },
      },
    });
  });
});

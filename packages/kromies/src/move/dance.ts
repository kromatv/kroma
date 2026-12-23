import { type Move, mirrored, type Step } from './pose';
import { smooth, sway } from './time';

const BEAT = 1.6;

/** From -1, all on its right foot, to 1, all on its left. It stays there longer than between. */
function weightAt(time: number): number {
  return 2 * smooth(0.5 + 0.72 * sway(time, BEAT)) - 1;
}

/** A foot leaves the ground only once the other one carries everything. */
function stepOf(weight: number): Step {
  const free = smooth((weight - 0.5) / 0.5);
  return { lift: 0.034 * free, toes: 13 * free };
}

/** From one foot to the other, with the knees bent on the way. */
export const dance: Move = {
  seconds: BEAT,
  pose: (time) => {
    const weight = weightAt(time);
    const swing = sway(time - 0.1, BEAT);
    return {
      aims: {
        armL: [0.86, 0.45 * swing - 0.12, 0.2],
        foreL: [0.5, 0.85 * swing, 0.34],
        armR: mirrored([0.86, -0.45 * swing - 0.12, 0.2]),
        foreR: mirrored([0.5, -0.85 * swing, 0.34]),
      },
      shift: 0.042 * weight,
      tilt: -8.5 * weight,
      turn: 7 * sway(time + 0.3, BEAT),
      rise: 0.008 - 0.03 * (1 - weight * weight),
      stretch: 1.02 - 0.06 * (1 - weight * weight),
      feet: { footL: stepOf(-weight), footR: stepOf(weight) },
    };
  },
};

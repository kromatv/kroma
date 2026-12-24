import { hands } from '../hands';
import { type Direction, mirrored, type Move, type Step } from '../pose';
import { bounce, smooth, sway } from '../time';
import { between, both, HIP, moved } from './places';

const BEAT = 0.5;

/** From -1, all on its right foot, to 1, all on its left, with a rest on each. */
function weightAt(time: number, seconds: number): number {
  return 2 * smooth(0.5 + 0.72 * sway(time, seconds)) - 1;
}

/** A foot leaves the ground only once the other one carries everything. */
function free(weight: number, lift = 0.03): Step {
  const share = smooth((weight - 0.5) / 0.5);
  return { lift: lift * share, toes: 14 * share };
}

function steps(weight: number, lift?: number) {
  return { footL: free(-weight, lift), footR: free(weight, lift) };
}

/** Its head in one elbow and the other arm to the sky, on one side, then on the other. */
const dab: Move = {
  seconds: 2.4,
  pose: (time) => {
    const side = 2 * smooth(0.5 + 1.6 * sway(time, 2.4)) - 1;
    const far: Direction = [0.43, 0.46, 0.05];
    const near: Direction = [-0.075, 0.41, 0.186];
    const left = between(mirrored(near), far, (1 + side) / 2);
    const right = between(mirrored(near), far, (1 - side) / 2);
    const low = 1 - side * side;
    return hands(left, mirrored(right), {
      tilt: -11 * side,
      turn: -14 * side,
      nod: 13 - 9 * low,
      shift: 0.026 * side,
      rise: -0.02 + 0.012 * bounce(time, 0.6) - 0.014 * low,
      stretch: 1.02 - 0.05 * low,
    });
  },
};

const robot: Move = {
  seconds: 4 * BEAT,
  pose: (time) => {
    const click = (from: number) => 2 * smooth(0.5 + 4 * sway(time - from, 4 * BEAT)) - 1;
    const [arm, body] = [click(0), click(BEAT)];
    const left: Direction = [0.36, 0.3 + 0.13 * arm, 0.13];
    const right: Direction = [-0.36, 0.3 - 0.13 * arm, 0.13];
    return hands(left, right, {
      turn: 13 * body,
      tilt: 5 * arm,
      shift: 0.014 * arm,
      rise: -0.008,
    });
  },
};

const twist: Move = {
  seconds: 2 * BEAT,
  pose: (time) => {
    const turned = sway(time, 2 * BEAT);
    const left: Direction = [0.3 - 0.07 * turned, 0.24, 0.13 + 0.07 * turned];
    const right: Direction = [-0.3 - 0.07 * turned, 0.24, 0.13 - 0.07 * turned];
    return hands(left, right, {
      turn: 24 * turned,
      tilt: -4 * turned,
      shift: 0.02 * turned,
      rise: -0.026 + 0.014 * bounce(time, BEAT),
      stretch: 0.97 + 0.035 * bounce(time, BEAT),
    });
  },
};

const disco: Move = {
  seconds: 4 * BEAT,
  pose: (time) => {
    const up = smooth(0.5 + 0.9 * sway(time, 2 * BEAT));
    const hand = between([0.02, 0.17, 0.19], [-0.375, 0.5, 0.06], up);
    return hands(moved(HIP, [0, 0, 0]), hand, {
      tilt: 7 - 15 * up,
      turn: 9 - 14 * up,
      shift: 0.026 * (2 * up - 1),
      rise: -0.02 + 0.016 * up,
      stretch: 0.97 + 0.05 * up,
      feet: { footR: free(2 * up - 1, 0.018) },
    });
  },
};

/** Its hips go round, and the rest follows a little late. */
const hula: Move = {
  seconds: 1.4,
  pose: (time) => {
    const wave = 0.03 * sway(time - 0.12, 1.4);
    const left: Direction = [0.39, 0.29 + wave, 0.1 + 0.03 * sway(time + 0.3, 1.4)];
    const right: Direction = [-0.39, 0.29 - wave, 0.1 + 0.03 * sway(time - 0.3, 1.4)];
    return hands(left, right, {
      shift: 0.036 * sway(time, 1.4),
      tilt: 8 * sway(time, 1.4),
      nod: 4 * sway(time + 0.35, 1.4),
      turn: 7 * sway(time - 0.35, 1.4),
      rise: -0.012 + 0.006 * sway(time, 0.7),
    });
  },
};

/** The guitar that nobody else sees. */
const riff: Move = {
  seconds: 2 * BEAT,
  pose: (time) => {
    const hit = bounce(time, BEAT);
    const strum: Direction = [-0.105, 0.155 + 0.06 * sway(time, BEAT), 0.19];
    const neck: Direction = [0.36 + 0.02 * sway(time, 2 * BEAT), 0.31, 0.14];
    return hands(neck, strum, {
      nod: 12 - 18 * hit,
      tilt: 7 + 2 * sway(time, 2 * BEAT),
      turn: -6,
      rise: -0.024 + 0.022 * hit,
      stretch: 0.97 + 0.045 * hit,
    });
  },
};

const sing: Move = {
  seconds: 3.2,
  holds: 'right',
  pose: (time) => {
    const wide = 0.5 + 0.5 * sway(time - 0.4, 3.2);
    const loose = between([0.27, 0.22, 0.16], [0.4, 0.42, 0.09], wide);
    return hands(loose, [-0.088, 0.196, 0.196], {
      tilt: 6 * sway(time, 3.2),
      nod: 2 - 8 * wide,
      shift: 0.016 * sway(time, 1.6),
      rise: -0.008 + 0.01 * sway(time, 0.8),
      stretch: 1 + 0.018 * sway(time, 0.8),
    });
  },
};

const drum: Move = {
  seconds: 2 * BEAT,
  pose: (time) => {
    const left = bounce(time, BEAT);
    const right = bounce(time + BEAT / 2, BEAT);
    return hands([0.19, 0.16 + 0.17 * left, 0.2], [-0.19, 0.16 + 0.17 * right, 0.2], {
      nod: 7 * sway(time, BEAT),
      tilt: 4 * sway(time, 2 * BEAT),
      rise: -0.012 + 0.012 * left,
      feet: { footR: { lift: 0, toes: 16 * right } },
    });
  },
};

const chicken: Move = {
  seconds: 4 * BEAT,
  pose: (time) => {
    const flap = 0.5 + 0.5 * sway(time, BEAT);
    const weight = weightAt(time, 4 * BEAT);
    const [left, right] = both([0.3 + 0.05 * flap, 0.27 + 0.1 * flap, 0.1]);
    return hands(left, right, {
      nod: 6 * sway(time + 0.1, BEAT),
      shift: 0.034 * weight,
      tilt: -6 * weight,
      rise: -0.02 + 0.016 * flap,
      stretch: 0.97 + 0.04 * flap,
      feet: steps(weight, 0.026),
    });
  },
};

/** Backwards on the spot: one heel up, the other foot sliding. */
const slide: Move = {
  seconds: 1.6,
  pose: (time) => {
    const weight = weightAt(time, 1.6);
    const [on, off] = [Math.max(0, weight), Math.max(0, -weight)];
    const swing = sway(time, 1.6);
    return hands([0.34, 0.2, 0.06 + 0.09 * swing], [-0.34, 0.2, 0.06 - 0.09 * swing], {
      turn: 20 + 4 * swing,
      nod: 6 + 2 * sway(time, 0.8),
      shift: 0.016 * weight,
      rise: -0.014,
      feet: {
        footL: { lift: 0, toes: -30 * off, ahead: 0.03 * swing },
        footR: { lift: 0, toes: -30 * on, ahead: -0.03 * swing },
      },
    });
  },
};

const conduct: Move = {
  seconds: 2.4,
  pose: (time) => {
    const wide = 0.05 * sway(time, 1.2);
    const high = 0.075 * sway(time + 0.3, 0.6);
    const [left, right] = both([0.27 + wide, 0.32 + high, 0.17]);
    return hands(left, right, {
      tilt: 5 * sway(time, 2.4),
      nod: -2 - 3 * sway(time + 0.3, 0.6),
      rise: 0.006 * sway(time, 1.2),
      stretch: 1 + 0.02 * sway(time, 0.6),
    });
  },
};

/** What a Kromie does when there is music. */
export const DANCES = {
  chicken,
  conduct,
  dab,
  disco,
  drum,
  hula,
  riff,
  robot,
  sing,
  slide,
  twist,
} as const satisfies Record<string, Move>;

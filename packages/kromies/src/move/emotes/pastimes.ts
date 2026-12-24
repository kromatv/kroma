import { hands } from '../hands';
import type { Direction, Move, Step } from '../pose';
import { blink, during, smooth, sway } from '../time';
import { ASIDE, between, both, HIP, moved } from './places';

/** Sitting on the ground, with its soles towards the reader. */
const LEGS: Step = { lift: 0, toes: 62, ahead: 0.085 };
const SITTING = { rise: -0.057, feet: { footL: LEGS, footR: LEGS } } as const;

/** One piece after another, from the bucket in its left arm. */
const munch: Move = {
  seconds: 1.8,
  holds: 'left',
  pose: (time) => {
    const up = during(time, [0.6, 1.2], 0.3);
    const chew = during(time, [0.9, 1.6], 0.2) * sway(time, 0.22);
    const hand = between([-0.1, 0.19, 0.24], [-0.03, 0.262, 0.182], up);
    return hands([0.27, 0.16, 0.16], hand, {
      nod: 3 * up,
      tilt: 2.5 * sway(time, 1.8),
      stretch: 1 + 0.008 * chew,
      rise: 0.003 * chew,
      eyes: blink(time, 1.8),
    });
  },
};

const sip: Move = {
  seconds: 3.6,
  holds: 'both',
  pose: (time) => {
    const up = during(time, [0.9, 1.9], 0.5);
    const [left, right] = both(between([0.098, 0.15, 0.19], [0.094, 0.206, 0.196], up));
    return hands(left, right, {
      nod: 3 - 8 * up,
      tilt: 3 * sway(time, 3.6),
      rise: 0.003 * sway(time, 1.8),
      stretch: 1 + 0.014 * sway(time, 1.8),
    });
  },
};

const meditate: Move = {
  seconds: 4,
  pose: (time) => {
    const breath = sway(time, 4);
    const [left, right] = both([0.03, 0.2 + 0.006 * breath, 0.19]);
    return hands(left, right, {
      ...SITTING,
      stretch: 1 + 0.026 * breath,
      nod: 2 - breath,
      tilt: sway(time, 4),
    });
  },
};

const yawn: Move = {
  seconds: 3.6,
  pose: (time) => {
    const wide = during(time, [0.7, 1.9], 0.6);
    const left = between(ASIDE, [0.39, 0.45, 0.06], wide);
    const right = between([-0.338, 0.182, 0.036], [-0.13, 0.268, 0.2], wide);
    return hands(left, right, {
      nod: 5 - 11 * wide,
      tilt: -7 * wide,
      rise: -0.014 + 0.026 * wide,
      stretch: 0.97 + 0.08 * wide,
    });
  },
};

const doze: Move = {
  seconds: 4,
  pose: (time) => {
    const nodding = smooth(0.5 + 0.7 * sway(time, 4));
    const [left, right] = both([0.2, 0.13, 0.15]);
    return hands(left, right, {
      ...SITTING,
      nod: 5 + 9 * nodding,
      tilt: 7 * nodding,
      stretch: 1.01 - 0.03 * nodding,
    });
  },
};

/** Arms behind nothing at all, and all the time in the world. */
const bask: Move = {
  seconds: 3.2,
  holds: 'left',
  pose: (time) => {
    const beat = Math.max(0, sway(time, 0.8));
    return hands([0.235, 0.12, 0.13], [-0.36, 0.36 + 0.012 * sway(time, 1.6), 0.1], {
      ...SITTING,
      nod: -5,
      tilt: -4 + 2 * sway(time, 3.2),
      feet: { footL: { ...LEGS, toes: 62 + 12 * beat }, footR: LEGS },
      stretch: 1 + 0.012 * sway(time, 1.6),
    });
  },
};

const present: Move = {
  seconds: 2.4,
  holds: 'left',
  pose: (time) => {
    const up = 0.5 + 0.5 * sway(time, 1.2);
    const free: Direction = [-0.34, 0.31 + 0.04 * up, 0.14];
    return hands([0.255, 0.215 + 0.022 * up, 0.2], free, {
      tilt: 5 * sway(time, 2.4),
      nod: -3,
      rise: -0.008 + 0.014 * up,
      stretch: 0.985 + 0.03 * up,
      eyes: blink(time, 2.4),
    });
  },
};

const hush: Move = {
  seconds: 2.6,
  pose: (time) => {
    const near = during(time, [0.3, 1.9], 0.3);
    const hand = between([-0.25, 0.23, 0.16], [-0.012, 0.246, 0.186], near);
    return hands(moved(HIP, [0, 0, 0]), hand, {
      nod: 6 * near,
      turn: 9 * sway(time, 2.6),
      tilt: 4 * near,
      rise: -0.012 * near,
      eyes: blink(time + 0.4, 2.6),
    });
  },
};

/** Both hands on something that needs all of its attention. */
const play: Move = {
  seconds: 2,
  holds: 'both',
  pose: (time) => {
    const steer = sway(time, 1);
    return hands([0.122, 0.168 + 0.02 * steer, 0.196], [-0.122, 0.168 - 0.02 * steer, 0.196], {
      tilt: 8 * steer,
      nod: 6,
      shift: 0.014 * steer,
      rise: -0.014 + 0.006 * sway(time, 0.5),
      eyes: blink(time, 2),
    });
  },
};

/** What a Kromie does with an evening. */
export const PASTIMES = {
  bask,
  doze,
  hush,
  meditate,
  munch,
  play,
  present,
  sip,
  yawn,
} as const satisfies Record<string, Move>;

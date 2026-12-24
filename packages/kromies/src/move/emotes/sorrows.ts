import { hands } from '../hands';
import type { Direction, Move } from '../pose';
import { blink, bounce, during, smooth, sway } from '../time';
import { ASIDE, between, both, CHEEK, EYE, HIP, moved, TOGETHER } from './places';

const SHAKE = 0.1;

const stomp: Move = {
  seconds: 1,
  pose: (time) => {
    const left = Math.max(0, sway(time, 1));
    const right = Math.max(0, -sway(time, 1));
    const shake = 0.007 * sway(time, SHAKE);
    const [fistL, fistR] = both([0.335 + shake, 0.2, 0.09]);
    return hands(fistL, fistR, {
      nod: 6,
      tilt: 5 * (left - right),
      shift: 0.03 * (right - left),
      rise: -0.012 + 0.012 * Math.max(left, right),
      stretch: 0.95 + 0.05 * Math.max(left, right),
      feet: {
        footL: { lift: 0.034 * left, toes: 0 },
        footR: { lift: 0.034 * right, toes: 0 },
      },
    });
  },
};

const sulk: Move = {
  seconds: 2.4,
  pose: (time) => {
    const tap = Math.max(0, sway(time, 0.6)) * during(time, [0.6, 1.8]);
    const breath = sway(time, 2.4);
    return hands([-0.092, 0.2, 0.182], [0.088, 0.176, 0.196], {
      turn: 15,
      tilt: -5,
      nod: 3 + breath,
      shift: 0.01,
      rise: -0.004 + 0.003 * breath,
      stretch: 1 + 0.014 * breath,
      feet: { footR: { lift: 0, toes: 22 * tap } },
    });
  },
};

const sob: Move = {
  seconds: 1.6,
  pose: (time) => {
    const rub = 0.014 * sway(time, 0.8);
    const lift = 0.012 * sway(time + 0.2, 0.8);
    const [left, right] = both(moved(EYE, [0.034 + rub, -0.052 + lift, 0]));
    return hands(left, right, {
      nod: 7 + 2 * sway(time, 0.4),
      tilt: 3 * sway(time, 1.6),
      rise: -0.02 + 0.006 * sway(time, 0.4),
      stretch: 0.965 + 0.014 * sway(time, 0.4),
    });
  },
};

const droop: Move = {
  seconds: 3,
  pose: (time) => {
    const sigh = during(time, [0.6, 1.4], 0.5);
    const swing = 0.012 * sway(time, 3);
    return hands(moved(ASIDE, [-0.02 + swing, -0.022, 0.05]), [-0.318 + swing, 0.16, 0.086], {
      nod: 13 - 5 * sigh,
      tilt: 4 + 2 * sway(time, 3),
      rise: -0.016 + 0.01 * sigh,
      stretch: 0.965 + 0.035 * sigh,
      eyes: blink(time, 3),
    });
  },
};

/** Both hands before it, and one foot that draws on the ground. */
const fidget: Move = {
  seconds: 2.4,
  pose: (time) => {
    const twiddle = 0.012 * sway(time, 0.8);
    return hands(moved(TOGETHER, [0, twiddle, 0]), [-0.046, 0.178 - twiddle, 0.172], {
      nod: 7,
      turn: -9 + 3 * sway(time, 2.4),
      tilt: 7 + 3 * sway(time, 2.4),
      shift: -0.016,
      rise: -0.008,
      feet: { footL: { lift: 0, toes: -24 - 8 * sway(time, 1.2) } },
      eyes: blink(time, 2.4),
    });
  },
};

const gasp: Move = {
  seconds: 2,
  pose: (time) => {
    const jump = during(time, [0.3, 1.3], 0.16);
    const shake = 0.003 * jump * sway(time, SHAKE);
    const [left, right] = both(moved(CHEEK, [shake, 0.012 * jump, 0.004]));
    return hands(left, right, {
      nod: 3 - 8 * jump,
      rise: -0.014 + 0.032 * jump,
      stretch: 0.96 + 0.1 * jump,
      tilt: 2 * sway(time, 2),
    });
  },
};

const reel: Move = {
  seconds: 2,
  pose: (time) => {
    const [across, along] = [sway(time, 2), sway(time + 0.5, 2)];
    const left: Direction = [0.38, 0.27 + 0.05 * along, 0.09];
    const right: Direction = [-0.38, 0.27 - 0.05 * along, 0.09];
    return hands(left, right, {
      tilt: 11 * across,
      nod: 7 * along,
      turn: 6 * along,
      shift: 0.028 * across,
      rise: -0.016,
      feet: { footL: { lift: 0, toes: 12 * Math.max(0, across) } },
    });
  },
};

const shrug: Move = {
  seconds: 2.4,
  pose: (time) => {
    const up = during(time, [0.4, 1.6], 0.28);
    const [left, right] = both(between(ASIDE, [0.375, 0.335, 0.15], up));
    return hands(left, right, {
      tilt: 9 * up,
      nod: -2 * up,
      rise: -0.006 + 0.012 * up,
      stretch: 1 + 0.03 * up,
      eyes: blink(time + 0.6, 2.4),
    });
  },
};

const facepalm: Move = {
  seconds: 3,
  pose: (time) => {
    const on = during(time, [0.3, 2.3], 0.24);
    const hand = between([-0.33, 0.24, 0.12], [-0.036, 0.345, 0.182], on);
    return hands(HIP, hand, {
      nod: 15 * on,
      turn: 6 * on * sway(time, 1),
      tilt: 3 * on,
      rise: -0.012 * on,
      stretch: 1 - 0.03 * on,
    });
  },
};

const tremble: Move = {
  seconds: 1.2,
  pose: (time) => {
    const shake = sway(time, SHAKE);
    const [left, right] = both([0.078 + 0.003 * shake, 0.206, 0.178]);
    return hands(left, right, {
      nod: 4,
      shift: 0.0035 * shake,
      tilt: 0.8 * sway(time + 0.03, SHAKE) + 2 * sway(time, 1.2),
      rise: -0.024,
      stretch: 0.955 + 0.008 * sway(time, 0.6),
    });
  },
};

/** Hands before its eyes, and one that opens to see. */
const hide: Move = {
  seconds: 3,
  pose: (time) => {
    const peek = during(time, [1.1, 2.1], 0.25);
    const shake = 0.0025 * sway(time, SHAKE);
    const left = between(moved(EYE, [shake, 0, 0]), [0.162, 0.236, 0.17], peek);
    return hands(left, [-0.082 + shake, 0.318, 0.168], {
      nod: 7 - 5 * peek,
      tilt: -5 * peek,
      turn: 5 * peek,
      rise: -0.022 + 0.012 * peek,
      stretch: 0.96 + 0.025 * peek,
    });
  },
};

const ache: Move = {
  seconds: 1.6,
  pose: (time) => {
    const throb = 0.5 + 0.5 * sway(time, 0.8);
    return hands([0.165, 0.452, 0.12], [-0.2, 0.2, 0.172], {
      tilt: 9 + 2 * sway(time, 1.6),
      nod: 6 * throb,
      rise: -0.02 + 0.008 * throb,
      stretch: 0.96 + 0.02 * throb,
      feet: { footR: { lift: 0.022 * smooth(throb), toes: 10 } },
      shift: 0.03,
    });
  },
};

/** Its head on one hand, for as long as it takes. */
const slump: Move = {
  seconds: 3.6,
  pose: (time) => {
    const breath = sway(time, 3.6);
    const drum = 0.01 * Math.max(0, sway(time, 0.45)) * during(time, [1.2, 2.4]);
    return hands([0.128, 0.226, 0.156], [-0.13, 0.166 + drum, 0.178], {
      tilt: -9 + breath,
      nod: 5 + breath,
      turn: -5,
      rise: -0.014 + 0.002 * breath,
      stretch: 0.975 + 0.012 * breath,
      eyes: blink(time, 3.6),
    });
  },
};

const quiver: Move = {
  seconds: 1,
  pose: (time) => {
    const jolt = bounce(time, 0.5);
    const [left, right] = both([0.31, 0.36 + 0.03 * jolt, 0.13]);
    return hands(left, right, {
      nod: -5,
      shift: 0.003 * sway(time, SHAKE),
      rise: 0.004 + 0.012 * jolt,
      stretch: 1.02 + 0.03 * jolt,
      feet: { footL: { lift: 0, toes: -18 * jolt }, footR: { lift: 0, toes: -18 * jolt } },
    });
  },
};

/** What a Kromie does when things are not as they should be. */
export const SORROWS = {
  ache,
  droop,
  facepalm,
  fidget,
  gasp,
  hide,
  quiver,
  reel,
  shrug,
  slump,
  sob,
  stomp,
  sulk,
  tremble,
} as const satisfies Record<string, Move>;

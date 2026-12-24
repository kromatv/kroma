import { hands } from '../hands';
import type { Move } from '../pose';
import { blink, bounce, during, smooth, sway } from '../time';
import { ASIDE, between, both, CHEEK, EYE, HIGH, HIP, moved } from './places';

const CLAP = 0.4;

const clap: Move = {
  seconds: 4 * CLAP,
  pose: (time) => {
    const open = bounce(time, CLAP);
    const [left, right] = both([0.048 + 0.12 * open, 0.205 + 0.02 * open, 0.176]);
    return hands(left, right, {
      nod: -2 + 3 * (1 - open),
      tilt: 5 * sway(time, 4 * CLAP),
      rise: -0.004 + 0.012 * open,
      stretch: 0.985 + 0.03 * open,
    });
  },
};

const hop: Move = {
  seconds: 1,
  pose: (time) => {
    const height = bounce(time, 0.5);
    const foot = { lift: 0, toes: -24 * height * height };
    const [left, right] = both([0.17, 0.235 + 0.035 * height, 0.168]);
    return hands(left, right, {
      tilt: 5 * sway(time, 1),
      rise: -0.024 + 0.06 * height,
      stretch: 0.93 + 0.1 * height,
      feet: { footL: foot, footR: foot },
    });
  },
};

const victory: Move = {
  seconds: 1.4,
  pose: (time) => {
    const up = smooth(0.5 + 0.8 * sway(time, 0.7));
    const fist = between([-0.33, 0.33, 0.14], [-0.33, 0.5, 0.06], up);
    return hands(moved(HIP, [0, 0.012 * up, 0]), fist, {
      tilt: -5 - 5 * up,
      shift: 0.012,
      nod: -4 * up,
      rise: -0.022 + 0.034 * up,
      stretch: 0.96 + 0.07 * up,
    });
  },
};

const heart: Move = {
  seconds: 1.6,
  holds: 'both',
  pose: (time) => {
    const beat = Math.max(0, sway(time, 0.8));
    const [left, right] = both([0.112, 0.168 + 0.016 * beat, 0.186 + 0.02 * beat]);
    return hands(left, right, {
      tilt: 7 * sway(time, 1.6),
      nod: 2 - 3 * beat,
      rise: 0.004 * beat,
      stretch: 1 + 0.02 * beat,
    });
  },
};

const kiss: Move = {
  seconds: 2.4,
  pose: (time) => {
    const at = during(time, [0.35, 0.9], 0.3);
    const away = during(time, [1.2, 1.8], 0.3);
    const mouth = between([-0.3, 0.2, 0.08], [-0.05, 0.262, 0.182], at);
    const hand = between(mouth, [-0.24, 0.3, 0.28], away);
    return hands(moved(HIP, [0, 0, 0]), hand, {
      tilt: 5 * at - 6 * away,
      turn: -6 * away,
      nod: 3 * at - 4 * away,
      stretch: 1 - 0.02 * at + 0.03 * away,
      rise: 0.006 * away,
    });
  },
};

const flex: Move = {
  seconds: 1.8,
  pose: (time) => {
    const strain = during(time, [0.3, 1.1], 0.3);
    const [left, right] = both(between([0.36, 0.4, 0.06], [0.326, 0.425, 0.09], strain));
    return hands(left, right, {
      nod: -3 + 5 * strain,
      turn: 9 * sway(time, 1.8),
      rise: -0.012 * strain,
      stretch: 1.03 - 0.06 * strain,
    });
  },
};

const peekaboo: Move = {
  seconds: 2.6,
  pose: (time) => {
    const shown = during(time, [1.05, 2.05], 0.22);
    const [left, right] = both(between(EYE, [0.37, 0.36, 0.12], shown));
    return hands(left, right, {
      nod: 5 - 9 * shown,
      tilt: 4 * sway(time, 2.6),
      rise: -0.014 + 0.026 * shown,
      stretch: 0.97 + 0.06 * shown,
    });
  },
};

const salute: Move = {
  seconds: 2.4,
  pose: (time) => {
    const up = during(time, [0.2, 1.7], 0.22);
    const hand = between([-0.338, 0.182, 0.036], [-0.176, 0.43, 0.142], up);
    return hands(ASIDE, hand, {
      tilt: -3 * up,
      nod: -3 * up,
      rise: 0.006 * up,
      stretch: 1 + 0.03 * up,
      eyes: blink(time + 0.5, 2.4),
    });
  },
};

const hug: Move = {
  seconds: 2,
  pose: (time) => {
    const wide = 0.5 + 0.5 * sway(time, 2);
    const [left, right] = both(between([0.17, 0.225, 0.22], [0.41, 0.35, 0.12], wide));
    return hands(left, right, {
      nod: 4 - 7 * wide,
      tilt: 5 * sway(time - 0.5, 2),
      rise: -0.012 + 0.018 * wide,
      stretch: 0.98 + 0.04 * wide,
    });
  },
};

const blush: Move = {
  seconds: 2.4,
  pose: (time) => {
    const [left, right] = both(moved(CHEEK, [0, 0.006 * sway(time, 0.6), 0]));
    return hands(left, right, {
      tilt: 8 * sway(time, 2.4),
      shift: 0.012 * sway(time, 2.4),
      nod: 4,
      rise: -0.006 + 0.006 * sway(time, 1.2),
      stretch: 1 + 0.015 * sway(time, 1.2),
    });
  },
};

const hurray: Move = {
  seconds: 1.2,
  pose: (time) => {
    const up = bounce(time, 0.6);
    const foot = { lift: 0, toes: -22 * up * up };
    const left = moved(HIGH, [0.02 * sway(time, 0.6), 0.05 * up, 0]);
    const right = moved([-0.3, 0.3, 0.13], [0, 0.05 * up, 0]);
    return hands(left, right, {
      tilt: 5 + 3 * sway(time, 1.2),
      rise: -0.022 + 0.054 * up,
      stretch: 0.94 + 0.09 * up,
      feet: { footL: foot, footR: foot },
    });
  },
};

/** What a Kromie does when it is glad. */
export const JOYS = {
  blush,
  clap,
  flex,
  heart,
  hop,
  hug,
  hurray,
  kiss,
  peekaboo,
  salute,
  victory,
} as const satisfies Record<string, Move>;

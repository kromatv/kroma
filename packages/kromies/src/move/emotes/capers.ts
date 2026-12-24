import { hands } from '../hands';
import type { Direction, Move, Step } from '../pose';
import { blink, bounce, during, smooth, sway } from '../time';
import { between, both, HIP, moved } from './places';

const wiggle: Move = {
  seconds: 0.8,
  pose: (time) => {
    const side = sway(time, 0.4);
    const [left, right] = both([0.33, 0.225, 0.09]);
    return hands(moved(left, [0, 0.02 * side, 0]), moved(right, [0, -0.02 * side, 0]), {
      shift: 0.022 * side,
      tilt: -7 * side,
      turn: 5 * sway(time, 0.8),
      rise: -0.02,
      stretch: 0.985,
    });
  },
};

const paws: Move = {
  seconds: 1.6,
  pose: (time) => {
    const dip = sway(time, 0.8);
    return hands([0.158, 0.222 + 0.028 * dip, 0.186], [-0.158, 0.222 - 0.028 * dip, 0.186], {
      tilt: 9 * sway(time, 1.6),
      nod: 1,
      rise: -0.012 + 0.006 * sway(time, 0.8),
      stretch: 1 + 0.015 * sway(time, 0.8),
      eyes: blink(time + 0.4, 1.6),
    });
  },
};

const sneeze: Move = {
  seconds: 2.4,
  pose: (time) => {
    const before = during(time, [0.3, 1.1], 0.5);
    const burst = during(time, [1.25, 1.45], 0.1);
    const [left, right] = both(between([0.2, 0.2, 0.16], [0.062, 0.244, 0.186], before));
    return hands(left, right, {
      nod: -10 * before + 26 * burst,
      rise: 0.012 * before - 0.032 * burst,
      stretch: 1 + 0.06 * before - 0.13 * burst,
      tilt: 2 * sway(time, 2.4),
    });
  },
};

const reign: Move = {
  seconds: 2.4,
  pose: (time) => {
    const twirl = 0.022 * sway(time, 0.8);
    const lift = 0.012 * sway(time + 0.2, 0.8);
    return hands(HIP, [-0.345 + twirl, 0.392 + lift, 0.11], {
      tilt: -3 + 2 * sway(time, 2.4),
      nod: -4,
      turn: 7 * sway(time, 2.4),
      stretch: 1.02 + 0.008 * sway(time, 1.2),
      eyes: blink(time, 2.4),
    });
  },
};

/** Fists on its hips, facing the wind. */
const stand: Move = {
  seconds: 2.8,
  pose: (time) => {
    const breath = sway(time, 2.8);
    const [left, right] = both(HIP);
    return hands(left, right, {
      nod: -5 + breath,
      turn: 10 + 3 * breath,
      stretch: 1.035 + 0.016 * breath,
      rise: 0.002,
      eyes: blink(time + 0.7, 2.8),
    });
  },
};

/** A foot that is dragged forward, and one that comes down toes first. */
function shuffled(share: number): Step {
  return { lift: 0.026 * smooth(share), toes: 8 * share };
}

function crept(share: number): Step {
  return { lift: 0.03 * smooth(share * 2 - 1), toes: -14 * share };
}

const lurch: Move = {
  seconds: 2.4,
  pose: (time) => {
    const side = sway(time, 2.4);
    return hands([0.17, 0.31 + 0.02 * side, 0.3], [-0.17, 0.31 - 0.02 * side, 0.3], {
      tilt: -9 * side,
      shift: 0.034 * side,
      nod: 3 * sway(time, 1.2),
      rise: -0.012,
      feet: { footL: shuffled(Math.max(0, -side)), footR: shuffled(Math.max(0, side)) },
    });
  },
};

const swim: Move = {
  seconds: 1.6,
  pose: (time) => {
    const stroke = (from: number): Direction => {
      const round = (2 * Math.PI * (time + from)) / 1.6;
      return [0.33, 0.29 + 0.13 * Math.sin(round), 0.14 + 0.09 * Math.cos(round)];
    };
    const [x, y, z] = stroke(0.8);
    return hands(stroke(0), [-x, y, z], {
      turn: 13 * sway(time, 1.6),
      tilt: 5 * sway(time + 0.4, 1.6),
      nod: 3,
      rise: -0.01 + 0.006 * sway(time, 0.8),
    });
  },
};

const glide: Move = {
  seconds: 2.8,
  pose: (time) => {
    const bank = sway(time, 2.8);
    const [left, right] = both([0.43, 0.285, 0.05]);
    return hands(left, right, {
      tilt: 15 * bank,
      turn: 8 * bank,
      shift: 0.03 * bank,
      nod: -3,
      rise: -0.008,
      feet: { footL: { lift: 0, toes: -18 * Math.max(0, bank) } },
    });
  },
};

const sneak: Move = {
  seconds: 2.4,
  holds: 'left',
  pose: (time) => {
    const side = 2 * smooth(0.5 + 0.8 * sway(time, 2.4)) - 1;
    const [left, right] = both([0.165, 0.252, 0.19]);
    return hands(moved(left, [0, 0.014 * side, 0]), moved(right, [0, -0.014 * side, 0]), {
      turn: 13,
      tilt: -6 * side,
      shift: 0.034 * side,
      nod: 4,
      rise: -0.018 + 0.012 * bounce(time, 1.2),
      feet: { footL: crept(Math.max(0, -side)), footR: crept(Math.max(0, side)) },
    });
  },
};

const rub: Move = {
  seconds: 1.6,
  holds: 'left',
  pose: (time) => {
    const round: Direction = [
      -0.035 + 0.034 * sway(time, 0.8),
      0.155 + 0.022 * sway(time + 0.2, 0.8),
      0.186,
    ];
    return hands([0.31, 0.25, 0.13], round, {
      tilt: 6 * sway(time, 1.6),
      nod: -2,
      rise: 0.004 * sway(time, 0.8),
      stretch: 1 + 0.018 * sway(time, 0.8),
    });
  },
};

const aim: Move = {
  seconds: 1.6,
  pose: (time) => {
    const left = smooth(0.5 + sway(time, 0.8));
    return hands(
      between([0.25, 0.2, 0.16], [0.21, 0.29, 0.29], left),
      between([-0.21, 0.29, 0.29], [-0.25, 0.2, 0.16], left),
      {
        tilt: 6 - 12 * left,
        turn: 7 - 14 * left,
        shift: 0.018 * (2 * left - 1),
        rise: -0.012 + 0.008 * bounce(time, 0.4),
      },
    );
  },
};

/** What a Kromie does for fun. */
export const CAPERS = {
  aim,
  glide,
  lurch,
  paws,
  reign,
  rub,
  sneak,
  sneeze,
  stand,
  swim,
  wiggle,
} as const satisfies Record<string, Move>;

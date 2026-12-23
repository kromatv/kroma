import { type Direction, mirrored, type Move } from './pose';
import { reach } from './reach';
import { blink, sway } from './time';

/** Seconds from the throw of one hand to the throw of the other. */
export const BEAT = 0.5;

/** Seconds that a hand keeps what it caught. */
export const HOLD = 0.36;

const ROUND = 2 * BEAT;

const INSIDE = 0.315;
const OUTSIDE = 0.375;
const LEVEL = 0.3;
const FORWARD = 0.072;

/** Where the left hand is, `since` seconds after it threw. It catches outside, dips under the
 *  weight, and throws from the inside. */
export function handAfterThrow(since: number): Direction {
  const free = ROUND - HOLD;
  const holding = since > free;
  const share = holding ? (since - free) / HOLD : since / free;
  const arch = Math.sin(Math.PI * share);
  const [from, to] = holding ? [OUTSIDE, INSIDE] : [INSIDE, OUTSIDE];
  return [from + (to - from) * share, LEVEL + (holding ? -0.055 : 0.02) * arch, FORWARD];
}

/** Throws up to three things from hand to hand. The left hand throws first. */
export const juggle: Move = {
  seconds: 4 * ROUND,
  pose: (time) => {
    const left = reach(handAfterThrow(time % ROUND));
    const right = reach(handAfterThrow((time + BEAT) % ROUND));
    const side = sway(time + 0.18, ROUND);
    return {
      aims: {
        armL: left.arm,
        foreL: left.fore,
        armR: mirrored(right.arm),
        foreR: mirrored(right.fore),
      },
      nod: -5,
      tilt: -2.4 * side,
      turn: 5 * sway(time, 2 * ROUND),
      shift: 0.01 * side,
      rise: -0.012 + 0.009 * sway(time - 0.1, BEAT),
      stretch: 1 + 0.014 * sway(time - 0.1, BEAT),
      eyes: blink(time, 4 * ROUND),
      look: [0.9 * sway(time - 0.07, ROUND), 0.9],
    };
  },
};

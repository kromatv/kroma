import { MathUtils } from 'three';
import type { Framings } from '#site/lib/scene/stage-view';

export const FRAMINGS: Framings = {
  wide: { across: 3.55, tall: 2.4, middle: 0.66 },
  tall: { across: 3.1, tall: 2.4, middle: 0.66 },
};

/** Seconds of the film on the television, then on the phone, then once more. */
const PERIOD = 13;
const LEAVES = 4.6;
const RETURNS = 11.4;
const TAKES = 1.1;

/** Where the film is: 0 on the television, 1 on the phone. */
export function handOverAt(seconds: number): number {
  const now = seconds % PERIOD;
  const gone = MathUtils.smootherstep(now, LEAVES, LEAVES + TAKES);
  const back = MathUtils.smootherstep(now, RETURNS, RETURNS + TAKES);
  return gone * (1 - back);
}

/** How much of the film is behind after so many seconds. The film goes on where it stopped. */
export function doneAt(seconds: number): number {
  return 0.34 + 0.3 * ((seconds % (4 * PERIOD)) / (4 * PERIOD));
}

/** How bright the screen is that the film is not on. */
const DARK = 0.05;

/** A film on its way from a television to a phone and back. */
export class HandOver {
  /** How bright each screen is, from 0 to 1. */
  readonly on = { television: 1, phone: DARK };
  #seconds = 0;

  /** Goes on, and says how much of the film is behind. */
  step(seconds: number): number {
    this.#seconds += seconds;
    const over = handOverAt(this.#seconds);
    this.on.television = MathUtils.lerp(1, DARK, over);
    this.on.phone = MathUtils.lerp(DARK, 1, over);
    return doneAt(this.#seconds);
  }
}

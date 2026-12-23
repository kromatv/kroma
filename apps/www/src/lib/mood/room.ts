import { MathUtils } from 'three';
import type { Framings } from '#site/lib/scene/stage-view';

export const FRAMINGS: Framings = {
  wide: { across: 5.9, tall: 2.5, middle: 0.86 },
  tall: { across: 3.35, tall: 2.9, middle: 0.9 },
};

/** Metres from the middle to each lamp. */
export const LAMP = { wide: 2.05, tall: 1.5 } as const;

/** How fast the lamps go up and down, in shares of the way a second. */
const PACE = 1.7;

const BEFORE = 1;
const DURING = 0.05;
const PAUSED = 0.45;

/** The lamps beside a television, that follow its film. */
export class Lamps {
  /** How bright they are. */
  readonly light = { current: BEFORE };
  #hasPlayed = false;

  follow({ isPlaying, seconds }: { isPlaying: boolean; seconds: number }): void {
    this.#hasPlayed ||= isPlaying;
    const paused = this.#hasPlayed ? PAUSED : BEFORE;
    this.light.current = MathUtils.damp(
      this.light.current,
      isPlaying ? DURING : paused,
      PACE,
      seconds,
    );
  }
}

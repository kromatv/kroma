import type { Framing, Framings } from '#site/lib/scene/stage-view';

const FRAMING: Framing = { across: 3.5, tall: 0.5, middle: 0.26, above: 0.13 };

/** The same in every picture: the names are under the machines, in shares of its width. */
export const FRAMINGS: Framings = { wide: FRAMING, tall: FRAMING };

/** Metres from the middle to each machine. */
export const PLACES = { disks: -1.12, laptop: 0, small: 1.1 } as const;

/** Where a machine is, in percent from the left of the picture. */
export function shareOf(machine: keyof typeof PLACES): number {
  return 50 + (100 * PLACES[machine]) / FRAMING.across;
}

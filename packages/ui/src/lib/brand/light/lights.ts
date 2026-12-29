import { bandsOf, evenly, type Layout } from './mesh';
import { chance, mix } from './numbers';
import { lightTone, WHEEL } from './palette';

const STEPS = evenly(48);
const STRANDS = 9;

/** The numbers of each point of `ring`. */
export const RING: Layout = [
  ['aStrip', 2],
  ['aWay', 4],
  ['aTone', 3],
];

/** The six arms of light that wind up into the wheel. */
export const ring = () =>
  bandsOf(
    RING,
    WHEEL.flatMap((tone, i) =>
      Array.from({ length: STRANDS }, (_, j) => ({
        steps: STEPS,
        at: (step: number, side: number) => [step, side],
        own: [
          i,
          (2 * j + 1) / STRANDS - 1,
          mix(0.35, 1, chance(i * 7 + j)),
          chance(i * 3 + j * 1.7),
          ...lightTone(tone),
        ],
      })),
    ),
  );

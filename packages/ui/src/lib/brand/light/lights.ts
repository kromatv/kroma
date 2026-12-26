import { bandsOf } from './mesh';
import { chance, mix } from './numbers';
import { lightTone, WHEEL } from './palette';

const STEPS = 48;
const STRANDS = 9;

/** The six arms of light that wind up into the wheel. */
export const ring = () =>
  bandsOf(
    [
      ['aStrip', 2],
      ['aWay', 4],
      ['aTone', 3],
    ],
    WHEEL.flatMap((_, i) =>
      Array.from({ length: STRANDS }, (__, j) => ({
        steps: STEPS,
        at: (step: number, side: number) => [step / STEPS, side],
        own: [
          i,
          (2 * j + 1) / STRANDS - 1,
          mix(0.35, 1, chance(i * 7 + j)),
          chance(i * 3 + j * 1.7),
          ...lightTone(i),
        ],
      })),
    ),
  );

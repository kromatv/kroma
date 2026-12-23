import type { Direction } from '@kromatv/spatial-nav';

export type Step = -1 | 1;

/** Left and Right step a row's value; every other key is left to the navigator. */
export const stepKeys =
  (onStep: (step: Step) => void) =>
  (direction: Direction): boolean => {
    if (direction !== 'left' && direction !== 'right') {
      return false;
    }
    onStep(direction === 'left' ? -1 : 1);
    return true;
  };

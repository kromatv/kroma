import type { KromieName } from '@kromatv/kromies';
import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import type { Framings, Shape } from '#site/lib/scene/stage-view';

/** Someone who lives with KROMA, and the film they are on. */
export interface Person {
  who: KromieName;
  color: string;
  poster: string;
}

export const PEOPLE: readonly Person[] = [
  { who: 'coco', color: WHEEL_COLORS[0], poster: 'wing-it' },
  { who: 'pop', color: WHEEL_COLORS[1], poster: 'tears-of-steel' },
  { who: 'azu', color: WHEEL_COLORS[3], poster: 'spring' },
  { who: 'vio', color: WHEEL_COLORS[5], poster: 'charge' },
];

export const STEP = { radius: 0.4, tall: 0.055 } as const;

export const POSTER = { wide: 0.53, tall: 0.785, round: 0.026 } as const;

const APART = 0.9;

export const FRAMINGS: Framings = {
  wide: { across: 3.96, tall: 2.12, middle: 0.86 },
  tall: { across: 1.98, tall: 1.95, middle: 0.83 },
};

/** Where each of them stands: beside each other, or two above two. */
export function placesIn(shape: Shape): [x: number, y: number, z: number][] {
  return PEOPLE.map((_, index) =>
    shape === 'wide'
      ? [APART * (index - 1.5), 0, 0]
      : [1.02 * ((index % 2) - 0.5), index < 2 ? 0.95 : 0, 0],
  );
}

import type { KromieName } from '@kromatv/kromies';
import type { Framings } from '#site/lib/scene/stage-view';

export const FRAMINGS: Framings = {
  wide: { across: 6.6, tall: 2.7, middle: 0.95 },
  tall: { across: 4, tall: 3.2, middle: 0.78 },
};

/** Metres from the middle to each home. */
export const APART = { wide: 1.75, tall: 0.98 } as const;

export const HOMES = [
  { side: -1, color: '#ff9a5c', who: 'coco' },
  { side: 1, color: '#7d8bff', who: 'indi' },
] as const satisfies readonly { side: -1 | 1; color: string; who: KromieName }[];

/** How large the television of a home is, in shares of the one in a living room. */
export const TELEVISION = { wide: 0.78, tall: 0.58 } as const;

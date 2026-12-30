import type { Outline } from '#site/lib/devices/outline';
import type { Framings } from '#site/lib/scene/stage-view';

/** Where the middle of a screen is on the floor of the scene, and how it is turned, in degrees. */
export interface Stand {
  at: readonly [x: number, y: number, z: number];
  /** To the reader's left, seen from the front. */
  turn: number;
  /** Backwards. */
  lean: number;
  /** How many times larger than it is it stands there. Defaults to 1. */
  larger?: number;
}

export const TV: Outline = { wide: 2.6, tall: 1.4625, round: 0.004 };
export const LAPTOP: Outline = { wide: 0.96, tall: 0.6206, round: 0.022, below: 0.002 };
export const TABLET: Outline = { wide: 0.66, tall: 0.455, round: 0.0164 };
export const PHONE: Outline = { wide: 0.226, tall: 0.4914, round: 0.0348 };
export const HANDHELD: Outline = { wide: 0.48, tall: 0.3, round: 0.004 };

/** How far back each leans, in degrees. The base of the laptop is made for its own, and so is the
 *  back of the handheld. */
export const LEANS = { laptop: 14, tablet: 9, phone: 5, handheld: 14 } as const;

export type Stands = Partial<Record<'laptop' | 'tablet' | 'phone', Stand>>;

/** How high the middle of a television on its stand is. */
export const TV_HIGH = 0.8584;

/** On a computer, all four. */
export const WIDE: Stands = {
  laptop: { at: [-1.38, 0.37, 0.74], turn: 17, lean: LEANS.laptop },
  tablet: { at: [1.2, 0.2505, 0.78], turn: -13, lean: LEANS.tablet },
  phone: { at: [1.74, 0.2556, 0.98], turn: -20, lean: LEANS.phone },
};

/** On a phone, the two that a hand and a sofa are for. */
export const TALL: Stands = {
  phone: { at: [0.98, 0.44, 0.9], turn: -14, lean: LEANS.phone, larger: 1.72 },
};

export const FRAMINGS: Framings = {
  wide: { across: 5.1, tall: 2.35, middle: 0.8 },
  tall: { across: 2.9, tall: 2.35, middle: 0.86 },
};

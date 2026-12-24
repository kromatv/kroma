import type { Framings, Shape } from '#site/lib/scene/stage-view';

/** Metres. Those behind stand on a taller one. */
export const STEP = { radius: 0.4, tall: 0.055 } as const;

export const FRAMINGS: Framings = {
  wide: { across: 4.15, tall: 1.76, middle: 0.66 },
  tall: { across: 3, tall: 2.05, middle: 0.8 },
};

type Place = readonly [x: number, y: number, z: number];

/** Where each of the six stands: four before two, or three before three. */
export const PLACES: Record<Shape, readonly Place[]> = {
  wide: [
    [-1.42, 0, 0.3],
    [-0.94, 0.56, -0.35],
    [-0.47, 0, 0.45],
    [0.47, 0, 0.45],
    [0.94, 0.56, -0.35],
    [1.42, 0, 0.3],
  ],
  tall: [
    [-0.9, 0.84, -0.38],
    [0, 0.84, -0.38],
    [0.9, 0.84, -0.38],
    [-0.9, 0, 0.45],
    [0, 0, 0.45],
    [0.9, 0, 0.45],
  ],
};

/** The middle of the ring a Kromie is made of, on a body that stands at the origin and looks at
 *  +z. One unit is one metre. */
export const MIDDLE = [0, 0.336, 0.03] as const;

/** From the pivot of the body down to the lowest point of its ring. */
export const PIVOT_TO_BOTTOM = 0.279;

/** From the pivot of the body down to the ground, on straight legs. */
export const PIVOT_TO_GROUND = 0.326;

/** How much higher an ankle is on a foot that stands on its heel, and on one on its toes. */
export const HEEL = 0.0113;
export const TOE = 0.063;

/** The left shoulder of a body that stands still. */
export const SHOULDER = [0.251, 0.27, 0.012] as const;

/** How long the two parts of an arm are. */
export const UPPER = 0.066;
export const FORE = 0.064;

/** The bones of the arms, each after the one that carries it. */
export const ARMS = ['armL', 'foreL', 'armR', 'foreR'] as const;

export type ArmName = (typeof ARMS)[number];

/** The feet, and the leg that each hangs from. */
export const FEET = { footL: 'legL', footR: 'legR' } as const;

export type FootName = keyof typeof FEET;

export const FOOT_NAMES = ['footL', 'footR'] as const satisfies readonly FootName[];

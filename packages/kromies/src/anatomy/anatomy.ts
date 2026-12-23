/** The middle of the ring a Kromie is made of, on a body that stands at the origin and looks at
 *  +z. One unit is one metre. */
export const MIDDLE = [0, 0.336, 0.03] as const;

/** From the middle of the ring to the middle of its tube. */
export const RING_RADIUS = 0.219;

/** How thick the tube of the ring is, from its own middle. */
export const TUBE_RADIUS = 0.07;

/** The round of the face, inside the ring. */
export const FACE_RADIUS = 0.172;

/** The bones that a move can point somewhere, each after the one that carries it. */
export const LIMBS = ['armL', 'foreL', 'legL', 'footL', 'armR', 'foreR', 'legR', 'footR'] as const;

export type LimbName = (typeof LIMBS)[number];

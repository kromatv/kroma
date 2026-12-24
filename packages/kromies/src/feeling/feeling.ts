/** What a face shows, as numbers, so one feeling can move into another. Lengths are metres on
 *  the face, and the rest goes from 0 to 1 unless it says otherwise. */
export interface Feeling {
  /** How far each eye is open: its left, then its right. */
  open: readonly [number, number];
  /** What a closed lid draws: 1 is a smile, -1 is asleep. */
  lid: number;
  /** The size of the eyes, 1 at rest. */
  size: number;
  /** Where the eyes look, right and up. */
  look: readonly [number, number];
  heart: number;
  star: number;
  /** Eyes pressed together, like two arrows that point at each other. */
  squeeze: number;
  /** Eyes that turn round and round. */
  spiral: number;
  /** Larger lights in the eyes. */
  sparkle: number;
  /** How far the upper lids come down over the eyes. */
  hood: number;
  /** How far those lids lean: above 0 is sad, below is angry. */
  hoodLean: number;
  brow: number;
  /** How far the brows lean: above 0 is worried, below is puzzled. */
  browLean: number;
  browLift: number;
  mouthWidth: number;
  /** The corners of the mouth: above 0 is a smile. */
  smile: number;
  gape: number;
  mouthLift: number;
  /** How far one corner of the mouth is over the other: above 0 its left one is higher. */
  smirk: number;
  /** A mouth that trembles. */
  wobble: number;
  /** The mouth of a cat. */
  cat: number;
  tongue: number;
  /** One tear under its left eye. */
  tear: number;
  /** Tears that run down both cheeks. */
  cry: number;
  /** A drop on the forehead. */
  sweat: number;
  blush: number;
}

export const CALM: Feeling = {
  open: [1, 1],
  lid: 0,
  size: 1,
  look: [0, 0],
  heart: 0,
  star: 0,
  squeeze: 0,
  spiral: 0,
  sparkle: 0,
  hood: 0,
  hoodLean: 0,
  brow: 0,
  browLean: 0,
  browLift: 0,
  mouthWidth: 0.0197,
  smile: 0.012,
  gape: 0,
  mouthLift: 0,
  smirk: 0,
  wobble: 0,
  cat: 0,
  tongue: 0,
  tear: 0,
  cry: 0,
  sweat: 0,
  blush: 0,
};

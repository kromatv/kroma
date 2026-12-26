export interface FilmProgram {
  vertex: string;
  fragment: string;
}

/** Points, each with the numbers of every attribute in a row, and which of them make a triangle. */
export interface FilmBody {
  layout: readonly (readonly [name: string, size: number])[];
  points: Float32Array;
  index: Uint16Array;
}

/** A picture that steps draw into, or read. */
export interface FilmPicture {
  wide: number;
  tall: number;
  /** Four bytes for each of its dots. A picture that has none is drawn by a step. */
  dots?: Uint8Array;
  /** Whether it goes on past its edges. Its sides are powers of two, then. */
  isEndless?: boolean;
  /** Whether it is kept in smaller sizes too, for where it is drawn far away. It has dots, then. */
  isFarToo?: boolean;
}

/**
 * How a step mixes with what is there: in its place, over it, added to it, added without ever passing
 * white, or cut out of it, where only as much stays as the step has alpha.
 */
export type FilmBlend = 'none' | 'over' | 'add' | 'screen' | 'cut';

/** The numbers of a uniform: `count` times `size` of them, from this place in each moment. */
export interface FilmNumbers {
  name: string;
  size: number;
  count: number;
  from: number;
}

export interface FilmStep {
  program: number;
  body: number;
  /** The picture it draws into, or -1 for the screen. */
  into: number;
  isFirst: boolean;
  blend: FilmBlend;
  reads: readonly (readonly [name: string, picture: number])[];
  numbers: readonly FilmNumbers[];
  /** The number of the moment that says how strong it is: a step with none left is not drawn. */
  power: number;
}

/** Where a film breathes until it may end: its clock swings there and back between these two seconds. */
export interface FilmRest {
  from: number;
  to: number;
  /** Seconds of a whole swing. */
  swing: number;
}

/**
 * A film for the graphics chip: what to draw, and every number that changes, for each of its moments.
 * A program may ask for `uView`, how many dots wide and tall the thing is that it draws into.
 */
export interface GlFilm {
  seconds: number;
  rest: FilmRest;
  /** Moments in a second. What is between two of them is in between their numbers. */
  rate: number;
  /** How many numbers a moment has. */
  stride: number;
  moments: Float32Array;
  /** The second that takes the longest to draw. It is drawn ahead, to see how large a picture the device can keep up with. */
  hardest: number;
  programs: readonly FilmProgram[];
  bodies: readonly FilmBody[];
  pictures: readonly FilmPicture[];
  /** Drawn at every frame. */
  steps: readonly FilmStep[];
}

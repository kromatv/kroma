import type { FilmBody } from '@kromatv/gl-film';

/** A band of light: a row of pairs of points, one on each of its edges. */
export interface Band<Step = number> {
  steps: readonly Step[];
  /** The numbers of the two edges at a step. The first of them that `layout` names, up to those of `own`. */
  at: (step: Step, side: number) => readonly number[];
  /** The numbers that are the same all along it. */
  own: readonly number[];
}

export type Layout = FilmBody['layout'];

/** The steps of a band that is cut into so many parts, from 0 to 1. */
export const evenly = (parts: number) => Array.from({ length: parts + 1 }, (_, i) => i / parts);

function writer(points: Float32Array) {
  let next = 0;
  return (numbers: readonly number[]) => {
    points.set(numbers, next);
    next += numbers.length;
  };
}

function trianglesOf(longs: readonly number[]): Uint16Array {
  const index = new Uint16Array(longs.reduce((sum, long) => sum + (long - 1) * 6, 0));
  let [next, first] = [0, 0];
  for (const long of longs) {
    for (let a = first; a < first + (long - 1) * 2; a += 2) {
      index.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], next);
      next += 6;
    }
    first += long * 2;
  }
  return index;
}

const sizeOf = (layout: Layout) => layout.reduce((sum, [, n]) => sum + n, 0);

/** All bands of a kind in one body. */
export function bandsOf<Step>(layout: Layout, bands: readonly Band<Step>[]): FilmBody {
  const longs = bands.map(({ steps }) => steps.length);
  const points = new Float32Array(longs.reduce((sum, long) => sum + long * 2, 0) * sizeOf(layout));
  const write = writer(points);
  for (const { steps, at, own } of bands) {
    for (const step of steps) {
      write(at(step, -1));
      write(own);
      write(at(step, 1));
      write(own);
    }
  }
  return { layout, points, index: trianglesOf(longs) };
}

/** In the place of a body that no moment of a film shows: one triangle without a size. */
export const unseen = (layout: Layout): FilmBody => ({
  layout,
  points: new Float32Array(sizeOf(layout) * 3),
  index: Uint16Array.of(0, 1, 2),
});

/** The whole picture, or the box of something: two triangles. */
export const FLAT: FilmBody = {
  layout: [['aCorner', 2]],
  points: Float32Array.of(-1, -1, 1, -1, -1, 1, 1, 1),
  index: Uint16Array.of(0, 1, 2, 2, 1, 3),
};

import type { FilmBody } from '@kromatv/gl-film';

/** A band of light: a row of pairs of points, one on each of its edges. */
export interface Band {
  steps: number;
  /** The numbers of the two edges at a step. The first of them that `layout` names, up to those of `own`. */
  at: (step: number, side: number) => readonly number[];
  /** The numbers that are the same all along it. */
  own: readonly number[];
}

export type Layout = FilmBody['layout'];

function writer(points: Float32Array) {
  let next = 0;
  return (numbers: readonly number[]) => {
    points.set(numbers, next);
    next += numbers.length;
  };
}

function trianglesOf(bands: readonly Band[]): Uint16Array {
  const index = new Uint16Array(bands.reduce((sum, { steps }) => sum + steps * 6, 0));
  let [next, first] = [0, 0];
  for (const { steps } of bands) {
    for (let a = first; a < first + steps * 2; a += 2) {
      index.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], next);
      next += 6;
    }
    first += steps * 2 + 2;
  }
  return index;
}

/** All bands of a kind in one body. */
export function bandsOf(layout: Layout, bands: readonly Band[]): FilmBody {
  const size = layout.reduce((sum, [, n]) => sum + n, 0);
  const points = new Float32Array(
    bands.reduce((sum, { steps }) => sum + (steps + 1) * 2, 0) * size,
  );
  const write = writer(points);
  for (const { steps, at, own } of bands) {
    for (let step = 0; step <= steps; step++) {
      write(at(step, -1));
      write(own);
      write(at(step, 1));
      write(own);
    }
  }
  return { layout, points, index: trianglesOf(bands) };
}

/** The whole picture, or the box of something: two triangles. */
export const FLAT: FilmBody = {
  layout: [['aCorner', 2]],
  points: Float32Array.of(-1, -1, 1, -1, -1, 1, 1, 1),
  index: Uint16Array.of(0, 1, 2, 2, 1, 3),
};

import { KROMA_LETTERS, KROMA_LOCKUP } from '#ui/lib/brand/lockup-paths';
import type { FilmBody } from '@kromatv/gl-film';
import { outlineOf, type Point, triosOf } from './outline';
import { type Letter, letterTone } from './palette';
import { leftward, rightward, trianglesOf } from './triangulate';
import { NOTES } from './tune';

/** Where the light of each letter comes from when it lands on it. */
export const COMES: Readonly<Record<Letter, Point>> = {
  k: [-120, -130],
  r: [-60, 130],
  m: [70, 130],
  a: [150, -130],
};

const { krWidth, maX, maWidth, height, gapLeft } = KROMA_LOCKUP;

/** The middle of the wheel in the drawing of the logo. */
export const HUB: Point = [krWidth + gapLeft + height / 2, height / 2];
export const LOGO_WIDTH = maX + maWidth;

const lineOf = (path: string) => outlineOf(path).map(([x, y]): Point => [x - HUB[0], HUB[1] - y]);

/** The edges of the letters, around the middle of the wheel and with up above. */
export const OUTLINES = {
  k: lineOf(KROMA_LETTERS.k),
  r: lineOf(KROMA_LETTERS.r),
  rHole: lineOf(KROMA_LETTERS.rHole),
  m: lineOf(KROMA_LETTERS.m),
  a: lineOf(KROMA_LETTERS.a),
  aHole: lineOf(KROMA_LETTERS.aHole),
} as const;

const { k, r, rHole, m, a, aHole } = OUTLINES;

interface Shape {
  letter: Letter;
  lines: readonly [Point[], ...Point[][]];
}

const SHAPES: readonly Shape[] = [
  { letter: 'k', lines: [leftward(k)] },
  { letter: 'r', lines: [leftward(r), rightward(rHole)] },
  { letter: 'm', lines: [leftward(m)] },
  { letter: 'a', lines: [leftward(a), rightward(aHole)] },
];

const SIZE = 10;

const away = (p: Point, q: Point) => Math.hypot(q[0] - p[0], q[1] - p[1]);

function normal(p: Point, q: Point): Point {
  const long = away(p, q);
  return [(q[1] - p[1]) / long, (p[0] - q[0]) / long];
}

function outward(before: Point, at: Point, after: Point): Point {
  const [one, two] = [normal(before, at), normal(at, after)];
  const [x, y] = [one[0] + two[0], one[1] + two[1]];
  const much = 2 / Math.max(0.35, x * x + y * y);
  return [x * much, y * much];
}

function pointsOf({ letter, lines }: Shape): number[] {
  const tone = [...letterTone(letter), NOTES[letter]];
  const near = Math.min(...lines.flat().map((p) => away(p, COMES[letter])));
  const points: number[] = [];
  for (const [before, p, after] of lines.flatMap(triosOf)) {
    const out = outward(before, p, after);
    const own = [...tone, (away(p, COMES[letter]) - near) / 100];
    points.push(...p, ...out, 1, ...own, ...p, ...out, 0, ...own);
  }
  return points;
}

function edgesOf(lines: readonly Point[][]): number[] {
  let start = 0;
  return lines.flatMap(({ length }) => {
    const first = start;
    start += length * 2;
    return Array.from({ length }, (_, i) => {
      const [u, v] = [first + i * 2, first + ((i + 1) % length) * 2];
      return [u, u + 1, v, v, u + 1, v + 1];
    }).flat();
  });
}

/** The four letters. Each point is there twice, half a dot inside of its edge and half a dot
 *  outside, where nothing is left of the letter: that smooths the edge. */
export function letters(): FilmBody {
  const points: number[] = [];
  const index: number[] = [];
  for (const shape of SHAPES) {
    const first = points.length / SIZE;
    const fill = trianglesOf(shape.lines).map((corner) => corner * 2);
    index.push(...[...fill, ...edgesOf(shape.lines)].map((corner) => first + corner));
    points.push(...pointsOf(shape));
  }
  return {
    layout: [
      ['aAt', 2],
      ['aOut', 3],
      ['aTone', 4],
      ['aFar', 1],
    ],
    points: Float32Array.from(points),
    index: Uint16Array.from(index),
  };
}

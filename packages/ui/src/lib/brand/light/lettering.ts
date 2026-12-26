import { KROMA_KR_PATH, KROMA_LOCKUP, KROMA_MA_PATH } from '#ui/lib/brand/lockup-paths';
import type { FilmBody } from '@kromatv/gl-film';
import { outlinesOf, type Point } from './outline';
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

function linesOf(path: string): Point[][] {
  return outlinesOf(path).map((line) => line.map(([x, y]): Point => [x - HUB[0], HUB[1] - y]));
}

const [k = [], r = [], rHole = []] = linesOf(KROMA_KR_PATH);
const [m = [], a = [], aHole = []] = linesOf(KROMA_MA_PATH);

/** The edges of the letters, around the middle of the wheel and with up above. */
export const OUTLINES = { k, r, rHole, m, a, aHole } as const;

interface Shape {
  letter: Letter;
  lines: readonly Point[][];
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
  const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  return [(q[1] - p[1]) / long, (p[0] - q[0]) / long];
}

function outward(line: readonly Point[], i: number): Point {
  const at = line[i] ?? HUB;
  const one = normal(line[(i + line.length - 1) % line.length] ?? at, at);
  const two = normal(at, line[(i + 1) % line.length] ?? at);
  const [x, y] = [one[0] + two[0], one[1] + two[1]];
  const much = 2 / Math.max(0.35, x * x + y * y);
  return [x * much, y * much];
}

function pointsOf({ letter, lines }: Shape): number[] {
  const tone = [...letterTone(letter), NOTES[letter]];
  const near = Math.min(...lines.flat().map((p) => away(p, COMES[letter])));
  return lines.flatMap((line) =>
    line.flatMap((p, i) => {
      const out = outward(line, i);
      const own = [...tone, (away(p, COMES[letter]) - near) / 100];
      return [...p, ...out, 1, ...own, ...p, ...out, 0, ...own];
    }),
  );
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

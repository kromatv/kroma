import { type Point, turnOf } from './outline';

const side = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

type Line = readonly Point[];

interface Corner {
  at: Point;
  index: number;
}

/** Cuts a line open to where a hole is the closest to it, so that both are one line. */
function bridged(loop: readonly Corner[], hole: readonly Corner[]): Corner[] {
  let nearest = { i: 0, j: 0, far: Number.POSITIVE_INFINITY };
  loop.forEach((a, i) => {
    hole.forEach((b, j) => {
      const far = (a.at[0] - b.at[0]) ** 2 + (a.at[1] - b.at[1]) ** 2;
      if (far < nearest.far) {
        nearest = { i, j, far };
      }
    });
  });
  const { i, j } = nearest;
  return [...loop.slice(0, i + 1), ...hole.slice(j), ...hole.slice(0, j + 1), ...loop.slice(i)];
}

type Three = readonly [Corner, Corner, Corner];

function threeAt(loop: readonly Corner[], i: number): Three | null {
  const n = loop.length;
  const [a, b, c] = [loop[(i + n - 1) % n], loop[i], loop[(i + 1) % n]];
  return a && b && c ? [a, b, c] : null;
}

const turnsLeft = ([a, b, c]: Three): boolean => side(a.at, b.at, c.at) > 1e-9;

const holds = ([a, b, c]: Three, { at, index }: Corner): boolean =>
  index !== a.index &&
  index !== b.index &&
  index !== c.index &&
  side(a.at, b.at, at) >= 0 &&
  side(b.at, c.at, at) >= 0 &&
  side(c.at, a.at, at) >= 0;

/** `inward` are the corners that turn inward: no other can lie in an ear. */
function isEar(loop: readonly Corner[], i: number, inward: readonly Corner[]): boolean {
  const three = threeAt(loop, i);
  return !!three && turnsLeft(three) && !inward.some((corner) => holds(three, corner));
}

function clipped(loop: Corner[]): number[] {
  const made: number[] = [];
  const rest = [...loop];
  const inward = loop.filter((_, i) => {
    const three = threeAt(loop, i);
    return three && !turnsLeft(three);
  });
  while (rest.length > 2) {
    const i = Math.max(
      0,
      rest.findIndex((_, k) => isEar(rest, k, inward)),
    );
    const n = rest.length;
    for (const at of [(i + n - 1) % n, i, (i + 1) % n]) {
      made.push(...rest.slice(at, at + 1).map(({ index }) => index));
    }
    rest.splice(i, 1);
  }
  return made;
}

/** The same line, running so that what it surrounds lies to its left. */
export const leftward = (line: readonly Point[]): Point[] =>
  turnOf(line) > 0 ? [...line] : [...line].reverse();

/** The same line, running so that what it surrounds lies to its right. */
export const rightward = (line: readonly Point[]): Point[] => leftward(line).reverse();

/** The triangles that fill a closed line and leave its holes free: the places of their corners
 *  among the points of all of them, in order. The line runs one way round, its holes the other. */
export function trianglesOf([outer, ...holes]: readonly [Line, ...Line[]]): number[] {
  let index = 0;
  const cornersOf = (line: Line) => line.map((at) => ({ at, index: index++ }));
  return clipped(holes.reduce((loop, hole) => bridged(loop, cornersOf(hole)), cornersOf(outer)));
}

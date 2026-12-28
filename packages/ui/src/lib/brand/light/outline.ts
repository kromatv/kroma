export type Point = readonly [number, number];

/** A cubic curve: where it begins, the two points that bend it, and where it ends. */
export type Bow = readonly [Point, Point, Point, Point];

type Trio = readonly [before: Point, at: Point, after: Point];

const CURVE_STEPS = 9;

/** The point of a curve that is so far along it, from 0 to 1. */
export function bowAt([a, b, c, d]: Bow, k: number): Point {
  const [p, q, r, s] = [(1 - k) ** 3, 3 * k * (1 - k) ** 2, 3 * k * k * (1 - k), k ** 3];
  return [p * a[0] + q * b[0] + r * c[0] + s * d[0], p * a[1] + q * b[1] + r * c[1] + s * d[1]];
}

function chunks<T>(all: readonly T[], size: number): (readonly T[])[] {
  return Array.from({ length: Math.floor(all.length / size) }, (_, i) =>
    all.slice(i * size, (i + 1) * size),
  );
}

const isPoint = (n: readonly number[]): n is Point => n.length === 2;
const isTrio = (points: readonly Point[]): points is Trio => points.length === 3;

type Goes = (at: Point, n: readonly number[]) => Point[];

const straight: Goes = (_, n) => chunks(n, 2).filter(isPoint);

const GOES: Readonly<Record<string, Goes>> = {
  C: (at, n) => {
    let from = at;
    return chunks(straight(at, n), 3)
      .filter(isTrio)
      .flatMap((trio) => {
        const bow: Bow = [from, ...trio];
        from = trio[2];
        return Array.from({ length: CURVE_STEPS }, (_, i) => bowAt(bow, (i + 1) / CURVE_STEPS));
      });
  },
  H: (at, n) => n.map((x) => [x, at[1]]),
  V: (at, n) => n.map((y) => [at[0], y]),
};

function lineOf(path: string): Point[] {
  const line: Point[] = [];
  for (const [step] of path.matchAll(/[MLHVC][^MLHVCZ]*/g)) {
    const n = Array.from(step.matchAll(/-?[\d.]+/g), ([told]) => Number(told));
    line.push(...(GOES[step.charAt(0)] ?? straight)(line.at(-1) ?? [0, 0], n));
  }
  return line;
}

/** Each point of a closed line, between the one before it and the one after it. */
export function triosOf(line: readonly Point[]): Trio[] {
  const trios: Trio[] = [];
  let before: Point | undefined;
  let at: Point | undefined;
  for (const after of [...line.slice(-1), ...line, ...line.slice(0, 1)]) {
    if (before && at) {
      trios.push([before, at, after]);
    }
    before = at;
    at = after;
  }
  return trios;
}

const same = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;

/** The points in order of a closed line, an SVG path of M, L, H, V and C. */
export const outlineOf = (path: string): Point[] =>
  triosOf(lineOf(path)).flatMap(([, p, q]) => (same(p, q) ? [] : [p]));

/** Twice the surface inside a closed line, negative when it runs the other way round. */
export const turnOf = (line: readonly Point[]): number =>
  triosOf(line).reduce((sum, [, [x, y], [u, v]]) => sum + x * v - u * y, 0);

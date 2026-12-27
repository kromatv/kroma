export type Point = readonly [number, number];

const CURVE_STEPS = 9;

function curve(from: Point, n: readonly number[]): Point[] {
  const [x1 = 0, y1 = 0, x2 = 0, y2 = 0, x3 = 0, y3 = 0] = n;
  return Array.from({ length: CURVE_STEPS }, (_, i) => {
    const k = (i + 1) / CURVE_STEPS;
    const [a, b, c, d] = [(1 - k) ** 3, 3 * k * (1 - k) ** 2, 3 * k * k * (1 - k), k ** 3];
    return [a * from[0] + b * x1 + c * x2 + d * x3, a * from[1] + b * y1 + c * y2 + d * y3];
  });
}

function chunks(n: readonly number[], size: number): number[][] {
  return Array.from({ length: Math.floor(n.length / size) }, (_, i) =>
    n.slice(i * size, (i + 1) * size),
  );
}

type Goes = (at: Point, n: readonly number[]) => Point[];

const GOES: Readonly<Record<string, Goes>> = {
  C: (at, n) =>
    chunks(n, 6).flatMap((six, i, all) => {
      const [x = at[0], y = at[1]] = all[i - 1]?.slice(4) ?? at;
      return curve([x, y], six);
    }),
  H: (at, n) => n.map((x) => [x, at[1]]),
  V: (at, n) => n.map((y) => [at[0], y]),
};

const straight: Goes = (_, n) => chunks(n, 2).map(([x = 0, y = 0]) => [x, y]);

function lineOf(path: string): Point[] {
  const line: Point[] = [];
  for (const [, kind = '', told = ''] of path.matchAll(/([MLHVC])([^MLHVCZ]*)/g)) {
    const n = (told.match(/-?[\d.]+/g) ?? []).map(Number);
    line.push(...(GOES[kind] ?? straight)(line.at(-1) ?? [0, 0], n));
  }
  return line;
}

const same = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;

/** The closed lines of an SVG path of M, L, H, V and C, each as its points in order. */
export function outlinesOf(path: string): Point[][] {
  return (path.match(/M[^M]+/g) ?? []).map((d) => {
    const line = lineOf(d);
    return line.filter((p, i) => !same(p, line[(i + 1) % line.length] ?? p));
  });
}

/** Twice the surface inside a closed line, negative when it runs the other way round. */
export function turnOf(line: readonly Point[]): number {
  return line.reduce((sum, [x, y], i) => {
    const [u, v] = line[(i + 1) % line.length] ?? [x, y];
    return sum + x * v - u * y;
  }, 0);
}

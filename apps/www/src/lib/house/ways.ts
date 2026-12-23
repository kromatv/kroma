import { CubicBezierCurve3, CurvePath, LineCurve3, QuadraticBezierCurve3, Vector3 } from 'three';
import type { ScreenName, Spot } from '#site/lib/house/plan';
import type { Shape } from '#site/lib/house/view';

/** The wall that every cable runs along. */
const WALL = -1.7;

const BEND = 0.16;

interface Way {
  /** Its corners along the wall: to the right, and up. */
  corners: readonly (readonly [number, number])[];
  /** The slack at its end: two handles and where it goes in. */
  slack?: readonly [Spot, Spot, Spot];
}

const WAYS: Record<ScreenName, Way> = {
  television: {
    corners: [
      [2.08, 1.21],
      [2.08, 1.98],
      [-0.2, 1.98],
      [-0.2, 1.75],
    ],
  },
  tablet: {
    corners: [
      [2.16, 1.21],
      [2.16, 4.62],
      [-1.43, 4.62],
      [-1.43, 4.01],
    ],
    slack: [
      [-1.43, 3.69, WALL],
      [-1.43, 3.6, -1.68],
      [-1.45, 3.6, -1.1],
    ],
  },
  laptop: {
    corners: [
      [2.24, 1.21],
      [2.24, 3.34],
    ],
    slack: [
      [2.24, 3.68, WALL],
      [2.06, 3.72, -1.4],
      [1.76, 3.3, -0.94],
    ],
  },
  phone: {
    corners: [
      [2.32, 1.21],
      [2.32, 1.98],
      [4.03, 1.98],
    ],
  },
};

function toward(from: Vector3, to: Vector3): Vector3 {
  const way = to.clone().sub(from);
  return way.setLength(Math.min(BEND, way.length() / 2)).add(from);
}

/** Straight from corner to corner, and round each of them. */
function along(points: readonly Vector3[]): CurvePath<Vector3> {
  const path = new CurvePath<Vector3>();
  let [from = new Vector3()] = points;
  const last = points.at(-1) ?? from;
  for (const [index, corner] of points.slice(1, -1).entries()) {
    const into = toward(corner, from);
    const out = toward(corner, points[index + 2] ?? last);
    path.add(new LineCurve3(from, into));
    path.add(new QuadraticBezierCurve3(into, corner, out));
    from = out;
  }
  path.add(new LineCurve3(from, last));
  return path;
}

/** The cable from the server to a screen, with its corners rounded. */
export function wayTo(screen: ScreenName): CurvePath<Vector3> {
  const { corners, slack } = WAYS[screen];
  const points = corners.map(([x, y]) => new Vector3(x, y, WALL));
  const path = along(points);
  const end = points.at(-1);
  if (slack && end) {
    const [first, second, last] = slack;
    path.add(
      new CubicBezierCurve3(
        end,
        new Vector3(...first),
        new Vector3(...second),
        new Vector3(...last),
      ),
    );
  }
  return path;
}

/** The little dome outside that the phone hears. */
export const HUB: Spot = [4.14, 1.98, WALL];

/** The two handles of the way through the air: over the garden, or down beside the house. */
const HANDLES: Record<Shape, (to: Spot) => readonly [Spot, Spot]> = {
  wide: ([x, y, z]) => {
    const [right, up, near] = HUB;
    const over = Math.max(up, y) + 3.1;
    return [
      [right + 0.35 * (x - right) + 0.6, over, near + 0.2 * (z - near)],
      [x + 0.1, over, near + 0.8 * (z - near)],
    ];
  },
  tall: ([, y, z]) => [
    [4.9, 2.3, -1],
    [4.5, y + 1.6, z],
  ],
};

/** The way through the air, from the house to a phone. */
export function wayThroughTheAir(to: Spot, shape: Shape): CubicBezierCurve3 {
  const [first, second] = HANDLES[shape](to);
  return new CubicBezierCurve3(
    new Vector3(...HUB),
    new Vector3(...first),
    new Vector3(...second),
    new Vector3(...to),
  );
}

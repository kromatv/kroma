import { CubicBezierCurve3, CurvePath, LineCurve3, QuadraticBezierCurve3, Vector3 } from 'three';
import type { ScreenName, Spot } from '#site/lib/house/plan';
import type { Shape } from '#site/lib/house/view';

/** The wall that every cable runs along. */
const WALL = -1.7;

const BEND = 0.16;

interface Way {
  /** Its corners: to the right, up, and towards the reader when it leaves the back wall. */
  corners: readonly (readonly [number, number, number?])[];
  /** The slack at its end: two handles and where it goes in. */
  slack?: readonly [Spot, Spot, Spot];
}

/** How far forward the cable to the phone goes along the wall beside the garden. */
const FORWARD = 0.95;

const WAYS: Record<ScreenName, Way> = {
  television: {
    corners: [
      [2.08, 1.21],
      [2.08, 1.8],
      [-0.2, 1.8],
      [-0.2, 1.7],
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
      [2.32, 1.72],
      [3.76, 1.72],
      [3.76, 1.72, FORWARD],
      [4.2, 1.72, FORWARD],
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
  const points = corners.map(([x, y, z = WALL]) => new Vector3(x, y, z));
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

/** Where the cable to the phone leaves the house. */
export const OUTLET: Spot = [4.2, 1.72, FORWARD];

/** Metres above the outlet that each handle of the way through the air stands. */
const RISE: Record<Shape, readonly [number, number]> = { wide: [1.45, 2.15], tall: [0.5, 0.2] };

/** The way through the air, from the house to a phone: one arc that leaves the wall and comes
 *  down into the hand. */
export function wayThroughTheAir(to: Spot, shape: Shape): CubicBezierCurve3 {
  const from = new Vector3(...OUTLET);
  const end = new Vector3(...to);
  const [first, second] = RISE[shape];
  return new CubicBezierCurve3(
    from,
    from
      .clone()
      .lerp(end, 0.27)
      .setY(from.y + first),
    from
      .clone()
      .lerp(end, 0.92)
      .setY(from.y + second),
    end,
  );
}

import { CubicBezierCurve3, CurvePath, LineCurve3, QuadraticBezierCurve3, Vector3 } from 'three';
import type { ScreenName, Spot } from '#site/lib/house/plan';
import type { Shape } from '#site/lib/house/view';

const WALL = -1.7;

const BEND = 0.16;

type Corner = readonly [number, number, number?];

interface Way {
  corners: readonly [Corner, Corner, ...Corner[]];
  slack?: readonly [Spot, Spot, Spot];
}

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

const at = ([x, y, z = WALL]: Corner) => new Vector3(x, y, z);

/** The cable from the server to a screen, with its corners rounded. */
export function wayTo(screen: ScreenName): CurvePath<Vector3> {
  const {
    corners: [start, first, ...rest],
    slack,
  } = WAYS[screen];
  const path = new CurvePath<Vector3>();
  let from = at(start);
  let corner = at(first);
  for (const next of rest.map(at)) {
    const into = toward(corner, from);
    const out = toward(corner, next);
    path.add(new LineCurve3(from, into));
    path.add(new QuadraticBezierCurve3(into, corner, out));
    from = out;
    corner = next;
  }
  path.add(new LineCurve3(from, corner));
  if (slack) {
    const [near, low, end] = slack;
    path.add(new CubicBezierCurve3(corner, at(near), at(low), at(end)));
  }
  return path;
}

/** Where the cable to the phone leaves the house. */
export const OUTLET: Spot = [4.2, 1.72, FORWARD];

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

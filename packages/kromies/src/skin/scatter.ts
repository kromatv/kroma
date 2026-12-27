import { type BufferGeometry, Triangle } from 'three';
import { finest } from './levels';
import { numberAt } from './numbers';

/** Points of a surface. Each has the three corners around it, and how much of each it is. */
export interface Spots {
  count: number;
  corners: Uint32Array;
  shares: Float32Array;
}

type WantedAt = (corner: number) => number;

/** Of the golden ratio: steps this long never fall on the same place, and any number of them in a
 *  row is even. */
const STEP = 0.618033988749895;

const FACE = new Triangle();

function cornersOf(body: BufferGeometry): Uint32Array {
  const { index } = body;
  const { start, count } = finest(body);
  return Uint32Array.from({ length: count }, (_, at) => index?.getX(start + at) ?? at);
}

/** How much is wanted on each face and on all the ones before it. */
function wantedUpTo(body: BufferGeometry, corners: Uint32Array, wantedAt: WantedAt): Float64Array {
  let total = 0;
  return Float64Array.from({ length: corners.length / 3 }, (_, face) => {
    const corner = 3 * face;
    const one = numberAt(corners, corner);
    const two = numberAt(corners, corner + 1);
    const three = numberAt(corners, corner + 2);
    FACE.setFromAttributeAndIndices(body.getAttribute('position'), one, two, three);
    total += FACE.getArea() * (wantedAt(one) + wantedAt(two) + wantedAt(three));
    return total;
  });
}

/** The first of these sums that reaches so far. */
function firstAt(sums: Float64Array, far: number): number {
  let [from, to] = [0, sums.length - 1];
  while (from < to) {
    const middle = Math.floor((from + to) / 2);
    if (numberAt(sums, middle) < far) {
      from = middle + 1;
    } else {
      to = middle;
    }
  }
  return from;
}

/** `count` points spread evenly over a body, more of them where they are wanted more. The first
 *  ones are spread as evenly as all of them, however many are taken. */
export function scatter(
  body: BufferGeometry,
  count: number,
  { next, wantedAt }: { next: () => number; wantedAt: WantedAt },
): Spots {
  const corners = cornersOf(body);
  const sums = wantedUpTo(body, corners, wantedAt);
  const total = sums.at(-1) ?? 0;
  const spots = { count, corners: new Uint32Array(3 * count), shares: new Float32Array(3 * count) };
  for (let at = 0; at < count; at += 1) {
    const face = 3 * firstAt(sums, (((at + 0.5) * STEP) % 1) * total);
    const far = Math.sqrt(next());
    const turn = next();
    spots.corners.set(corners.subarray(face, face + 3), 3 * at);
    spots.shares[3 * at] = 1 - far;
    spots.shares[3 * at + 1] = far * (1 - turn);
    spots.shares[3 * at + 2] = far * turn;
  }
  return spots;
}

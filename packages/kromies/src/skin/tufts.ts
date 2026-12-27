import { Vector3 } from 'three';
import { numberAt, numbers } from './numbers';

/** Metres from one tuft to the next. */
const APART = 0.022;

/** The tufts come again after so many, which nobody sees on a body with other shapes there. */
const MANY = 16;

const NEXT = numbers(23);

const STREWN = Float32Array.from({ length: 3 * MANY ** 3 }, NEXT);

/** The cell of a hair, then the ones beside it, across an edge and across a corner. */
const AROUND = Array.from({ length: 27 }, (_, cell) => [
  (cell % 3) - 1,
  (Math.floor(cell / 3) % 3) - 1,
  Math.floor(cell / 9) - 1,
])
  .sort((one, other) => Math.hypot(...one) - Math.hypot(...other))
  .flat();

const [HERE, WITHIN, CELL] = [new Vector3(), new Vector3(), new Vector3()];
const [AT, WAY] = [new Vector3(), new Vector3()];

/** How far a cell beside this one is at least, along one axis. */
function gap(step: number, within: number): number {
  if (step === 0) {
    return 0;
  }
  return step < 0 ? within : 1 - within;
}

function leastTo(cell: number): number {
  const x = gap(numberAt(AROUND, cell), WITHIN.x);
  const y = gap(numberAt(AROUND, cell + 1), WITHIN.y);
  const z = gap(numberAt(AROUND, cell + 2), WITHIN.z);
  return x * x + y * y + z * z;
}

/** The way to the tuft that stands in a cell. */
function wayTo(cell: number): Vector3 {
  CELL.fromArray(AROUND, cell).add(HERE);
  const strewn = 3 * (((CELL.x & 15) * MANY + (CELL.y & 15)) * MANY + (CELL.z & 15));
  return WAY.fromArray(STREWN, strewn).add(CELL).sub(AT);
}

/** Says the way from this root of a hair to the middle of its tuft, in metres, and answers how
 *  close that is, from 0 to 1. One tuft stands somewhere in every cell of space. */
export function tuftFrom(root: Vector3, way: Vector3): number {
  AT.copy(root).divideScalar(APART);
  HERE.copy(AT).floor();
  WITHIN.subVectors(AT, HERE);
  let least = Infinity;
  for (let cell = 0; cell < AROUND.length; cell += 3) {
    if (leastTo(cell) < least && wayTo(cell).lengthSq() < least) {
      least = WAY.lengthSq();
      way.copy(WAY);
    }
  }
  way.multiplyScalar(APART);
  return Math.max(0, 1 - Math.sqrt(least));
}

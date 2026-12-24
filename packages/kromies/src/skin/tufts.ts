import { Vector3 } from 'three';
import { numbers } from './numbers';

/** Metres from one tuft to the next. */
const APART = 0.022;

/** The tufts come again after so many, which nobody sees on a body with other shapes there. */
const MANY = 16;

const NEXT = numbers(23);

const STREWN = Array.from(
  { length: MANY ** 3 },
  () => new Vector3(Math.fround(NEXT()), Math.fround(NEXT()), Math.fround(NEXT())),
);

const AROUND = Array.from(
  { length: 27 },
  (_, cell) =>
    new Vector3((cell % 3) - 1, (Math.floor(cell / 3) % 3) - 1, Math.floor(cell / 9) - 1),
);

const [HERE, AT, CELL, WAY] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

/** Where in its cell the tuft stands. */
function strewnIn({ x, y, z }: Vector3): Vector3 {
  return STREWN[((x & 15) * MANY + (y & 15)) * MANY + (z & 15)] ?? HERE;
}

/** Says the way from this root of a hair to the middle of its tuft, in metres, and answers how
 *  close that is, from 0 to 1. One tuft stands somewhere in every cell of space. */
export function tuftFrom(root: Vector3, way: Vector3): number {
  AT.copy(root).divideScalar(APART);
  HERE.copy(AT).floor();
  let least = Infinity;
  for (const beside of AROUND) {
    CELL.addVectors(HERE, beside);
    WAY.copy(CELL).add(strewnIn(CELL)).sub(AT);
    const away = WAY.lengthSq();
    if (away < least) {
      least = away;
      way.copy(WAY);
    }
  }
  way.multiplyScalar(APART);
  return Math.max(0, 1 - Math.sqrt(least));
}

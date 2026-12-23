import { MathUtils } from 'three';

/** Where the seats look: to the right of the reader, in radians. */
export const TURN = MathUtils.degToRad(36);

const FIRST = { x: -0.42, z: 0.55 };

/** Metres from one row to the next, and between the two seats of a row. */
const ROW = 1.16;
const APART = 0.83;

export interface Place {
  /** From the front to the back. */
  row: number;
  /** 0 is next to the aisle, 1 next to the window. */
  seat: 0 | 1;
  /** Metres above the seat. */
  high?: number;
  /** Metres in front of the middle of the cushion. */
  ahead?: number;
}

/** Where a seat is in the cabin, as it was drawn. */
export function placeOf({ row, seat, high = 0, ahead = 0 }: Place): [number, number, number] {
  const away = ROW * row - ahead;
  const across = APART * seat;
  return [
    FIRST.x + across * Math.cos(TURN) - away * Math.sin(TURN),
    high,
    FIRST.z - across * Math.sin(TURN) - away * Math.cos(TURN),
  ];
}

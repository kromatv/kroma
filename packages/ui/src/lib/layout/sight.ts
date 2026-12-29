/** How much of a view has to show for it to be looked at. */
export const ENOUGH = 0.5;

interface Room {
  width: number;
  height: number;
}

interface Box extends Room {
  x: number;
  y: number;
}

const share = (from: number, length: number, room: number): number =>
  Math.max(0, Math.min(from + length, room) - Math.max(from, 0)) / length;

/** Whether enough of a box shows in a window. A box with no size, which a view
 *  not laid out yet has, counts as seen. */
export function isInSight({ x, y, width, height }: Box, room: Room): boolean {
  const seen = share(x, width, room.width) * share(y, height, room.height);
  return Number.isNaN(seen) || seen >= ENOUGH;
}

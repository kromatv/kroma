const AT_THE_END_MS = 2000;

/** Whether a player at `playerMs` of a title that ends at `endMs` has nothing
 *  left to follow of a room at `roomMs`: the room went past the end, and the
 *  player is at it. Never while the end is unknown. */
export function pastTheEnd(endMs: number | null, roomMs: number, playerMs: number): boolean {
  return endMs !== null && roomMs >= endMs && playerMs >= endMs - AT_THE_END_MS;
}

/** `positionMs`, but no further than the title's end at `endMs`. */
export function withinTitle(endMs: number | null, positionMs: number): number {
  return endMs === null ? positionMs : Math.min(positionMs, endMs);
}

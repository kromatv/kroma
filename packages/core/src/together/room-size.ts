const ROOM_SIZE = 8;

/** How many more people a room can take: it holds `ROOM_SIZE` people at most,
 * and the `watching` count is already in it, by default the one starting it. */
export function roomPlaces(watching = 1): number {
  return Math.max(0, ROOM_SIZE - watching);
}

/** Whether the people in `invite` fill a room that `watching` people are
 * already in, by default the one starting it. */
export function isRoomFull(invite: readonly string[], watching?: number): boolean {
  return invite.length >= roomPlaces(watching);
}

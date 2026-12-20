const ROOM_SIZE = 8;

/** Whether the people in `invite` fill a room, which holds `ROOM_SIZE` people
 * at most: the `watching` count already in it, by default the one starting
 * it, and everyone invited. */
export function isRoomFull(invite: readonly string[], watching = 1): boolean {
  return invite.length + watching >= ROOM_SIZE;
}

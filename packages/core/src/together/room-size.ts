const ROOM_SIZE = 8;

/** Whether the people in `invite` fill a room, which holds `ROOM_SIZE` people
 * at most, the one starting it included. */
export function isRoomFull(invite: readonly string[]): boolean {
  return invite.length >= ROOM_SIZE - 1;
}

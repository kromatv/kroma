import type { Room } from '@kromatv/client/together';

/** Where `room` is at `serverMs` on the server's clock: moving on from its
 * anchor while it plays, and on the anchor otherwise, including before a start
 * set ahead. */
export function roomPositionMs(room: Pick<Room, 'phase' | 'anchor'>, serverMs: number): number {
  const { positionMs, atServerMs } = room.anchor;
  if (room.phase !== 'playing') {
    return positionMs;
  }
  return positionMs + Math.max(0, serverMs - atServerMs);
}

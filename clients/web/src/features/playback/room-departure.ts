import type { RoomSession } from '@kromatv/core';

const LEAVE_AFTER_MS = 2000;

const departures = new Map<string, () => void>();

/** Stop `session` now and leave its room two seconds later, unless a player
 * opens in the same room before then: a player drawn again, as when the page
 * around it mounts twice, keeps its place in the room. A room that is over,
 * or that the person left, is not left again. */
export function leaveSoon(session: RoomSession): void {
  const { room } = session.snapshot();
  const roomId = room.id;
  session.stop();
  if (room.phase === 'ended') {
    return;
  }
  const timer = setTimeout(() => {
    departures.delete(roomId);
    void session.leave();
  }, LEAVE_AFTER_MS);
  departures.set(roomId, () => clearTimeout(timer));
}

/** Call off a leave `leaveSoon` scheduled for the room `session` watches in. */
export function stayIn(session: RoomSession): void {
  const roomId = session.snapshot().room.id;
  departures.get(roomId)?.();
  departures.delete(roomId);
}

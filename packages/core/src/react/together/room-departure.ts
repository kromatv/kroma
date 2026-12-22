import type { RoomSession } from '../../together';

const LEAVE_AFTER_MS = 2000;

interface Departure {
  session: RoomSession;
  cancel: () => void;
}

const departures = new Map<string, Departure>();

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
  departures.set(roomId, { session, cancel: () => clearTimeout(timer) });
}

/** Call off a leave `leaveSoon` scheduled for the room `session` watches in,
 * and let `session` carry on from the one that was leaving: what was said in
 * the room, and the change that brought this player, as when the room moved
 * on to the title it plays. */
export function stayIn(session: RoomSession): void {
  const roomId = session.snapshot().room.id;
  const leaving = departures.get(roomId);
  departures.delete(roomId);
  leaving?.cancel();
  if (leaving && leaving.session !== session) {
    session.carryOn(leaving.session);
  }
}

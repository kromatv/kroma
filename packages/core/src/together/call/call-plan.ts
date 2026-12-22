import type { UserId } from '@kromatv/client/accounts';
import type { Peer, Room } from '@kromatv/client/together';

const MOST_CAMERAS = 4;

/** The devices a device of `viewer` hears and sees in `room`: the one each
 * other member talks or shows their face from, never one of the viewer's own
 * account (PLAY-152), and none for someone not in the room. */
export function talkersFor(room: Room, viewer: UserId | null): Peer[] {
  if (!room.members.some((member) => member.userId === viewer)) {
    return [];
  }
  return room.members.flatMap(({ userId, call }) =>
    userId !== viewer && (call?.mic || call?.camera) ? [{ userId, peer: call.peer }] : [],
  );
}

/** The people in `room` who may hear and see `viewer` (PLAY-157). */
export function audienceFor(room: Room, viewer: UserId | null): Set<UserId> {
  const others = room.members.filter(({ userId }) => userId !== viewer);
  return new Set(others.map(({ userId }) => userId));
}

/** Whether the others in `room` have as many cameras on as it takes
 * (PLAY-150). */
export function camerasFull(room: Room, viewer: UserId | null): boolean {
  const on = room.members.filter(({ userId, call }) => userId !== viewer && call?.camera);
  return on.length >= MOST_CAMERAS;
}

const partOf = (room: Room, viewer: UserId | null) =>
  room.members.find(({ userId }) => userId === viewer)?.call;

/** Whether `viewer` now talks in `room` from a device other than `peer`
 * (PLAY-151). */
export function talksElsewhere(room: Room, viewer: UserId | null, peer: string): boolean {
  const part = partOf(room, viewer);
  return part != null && part.peer !== peer;
}

/** Whether the others are heard on the device of `peer`, the person's own: the
 * one their microphone is on hears them alone, so that no microphone sends
 * back a voice another of their screens plays (PLAY-166). */
export function hearsHere(room: Room, viewer: UserId | null, peer: string): boolean {
  return !(partOf(room, viewer)?.mic && talksElsewhere(room, viewer, peer));
}

/** One key per device of a call. */
export const peerKey = ({ userId, peer }: Peer): string => `${userId}/${peer}`;

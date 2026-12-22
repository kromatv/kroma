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

/** Whether `viewer` now talks in `room` from a device other than `peer`
 * (PLAY-151). */
export function talksElsewhere(room: Room, viewer: UserId | null, peer: string): boolean {
  const part = room.members.find((member) => member.userId === viewer)?.call;
  return part != null && part.peer !== peer;
}

/** One key per device of a call. */
export const peerKey = ({ userId, peer }: Peer): string => `${userId}/${peer}`;

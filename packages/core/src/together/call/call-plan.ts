import type { UserId } from '@kromatv/client/accounts';
import type { Peer, Room } from '@kromatv/client/together';

/** The devices whose voice a device of `viewer` plays in `room`: the device
 * each other member talks from, never one of the viewer's own account
 * (PLAY-152), and none for someone not in the room. */
export function voicesFor(room: Room, viewer: UserId | null): Peer[] {
  if (!room.members.some((member) => member.userId === viewer)) {
    return [];
  }
  return room.members.flatMap(({ userId, call }) =>
    userId !== viewer && call?.mic ? [{ userId, peer: call.peer }] : [],
  );
}

/** Whether `viewer` now talks in `room` from a device other than `peer`
 * (PLAY-151). */
export function talksElsewhere(room: Room, viewer: UserId | null, peer: string): boolean {
  const part = room.members.find((member) => member.userId === viewer)?.call;
  return part != null && part.peer !== peer;
}

/** One key per device of a call. */
export const peerKey = ({ userId, peer }: Peer): string => `${userId}/${peer}`;

import type { DeviceStore } from '@kromatv/ui/device-store';

const ROOM = 'kroma.downloads.aheadRoom';
const GIGABYTE = 1024 ** 3;
const LEFT_FREE = 2 * GIGABYTE;

/** What the titles the phone downloads by itself may take on it, in gigabytes:
 * the choices, where 0 is none. */
export const AHEAD_ROOMS = [0, 5, 10, 20, 50] as const;
export type AheadRoom = (typeof AHEAD_ROOMS)[number];

/** The choice `kept` spells, none for anything else. */
export function toAheadRoom(kept: string | null | undefined): AheadRoom {
  return AHEAD_ROOMS.find((room) => String(room) === kept) ?? 0;
}

/** The choice made on this device, none until there is one. */
export function aheadRoom(store: DeviceStore | null): AheadRoom {
  return toAheadRoom(store?.getItem(ROOM));
}

export function keepAheadRoom(store: DeviceStore | null, room: AheadRoom): void {
  if (room === 0) {
    store?.removeItem(ROOM);
  } else {
    store?.setItem(ROOM, String(room));
  }
}

/** The bytes those titles may take now: the choice, or less on a phone that is
 * nearly full, where `held` is what they take already and `free` what nothing
 * takes. */
export function roomInBytes(room: AheadRoom, { held, free }: { held: number; free: number }) {
  return Math.min(room * GIGABYTE, Math.max(0, held + free - LEFT_FREE));
}

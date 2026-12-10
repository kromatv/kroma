import type { HueGroup, Placed, Rule } from './api.gen';

/** A room of the account's home, with the names of the televisions in it. */
export interface Room {
  name: string;
  televisions: string[];
}

/** Every room a television was given, by name, with the televisions in each. */
export function roomsOf(devices: readonly Placed[]): Room[] {
  const rooms = new Map<string, string[]>();
  for (const device of devices) {
    if (device.room) {
      rooms.set(device.room, [...(rooms.get(device.room) ?? []), device.name]);
    }
  }
  return [...rooms]
    .map(([name, televisions]) => ({ name, televisions }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function folded(name: string): string {
  return name.trim().toLocaleLowerCase();
}

/** The Hue room or zone a room's rules light: the one they already use, else
 *  the one named like the room, else the bridge's only one. */
export function lightOf(room: string, groups: readonly HueGroup[], rules: readonly Rule[]): string {
  const named = groups.find((group) => folded(group.name) === folded(room));
  const only = groups.length === 1 ? groups[0] : undefined;
  return rules[0]?.light ?? named?.id ?? only?.id ?? '';
}

/** The names a television's room can take: the rooms already given, then the
 *  common ones nobody used yet. */
export function roomChoices(rooms: readonly Room[], common: readonly string[]): string[] {
  return [...new Set([...rooms.map((room) => room.name), ...common])];
}

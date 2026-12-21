import { Room } from '@kromatv/client/together';

/** A room on `itemId`, playing, with `names` watching in that order, as
 *  `GET /api/together/rooms` lists it. */
export function listedRoom(id: string, itemId: string, names: readonly string[]): Room {
  return Room.parse({
    id,
    itemId,
    phase: 'playing',
    anchor: { positionMs: 0, atServerMs: 0 },
    seq: 1,
    members: names.map((name) => ({ userId: `u-${name}`, name, state: 'watching' })),
  });
}

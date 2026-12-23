import type { Licence } from '../standing';
import { nearest, type Place, placesOf, type Point } from './places';
import type { Placed, Relay } from './relay-store';

/** Which relays a server goes through, and where they are. */
export interface Seat {
  /** Null while no relay is in use. */
  place: string | null;
  relays: Relay[];
  /** Every place its owner may choose. */
  open: Place[];
}

const placesWithRelays = (relays: readonly Placed[]) => [
  ...new Set(relays.filter(({ isThere }) => isThere).map(({ place }) => place)),
];

/** The place the owner of `licence` chose while a relay is there, or the nearest to `from`. A
 *  server that comes from another place keeps the relays there until it asks again, for the
 *  visitors whose resolver still leads to them. */
export function seatFor(
  relays: readonly Placed[],
  { place: chosen, ledTo }: Licence,
  from: Point | null,
): Seat {
  const ids = placesWithRelays(relays);
  const place = ids.find((id) => id === chosen) ?? nearest(ids, from);
  return {
    place,
    relays: relays
      .filter((relay) => relay.place === place || relay.place === ledTo)
      .map(({ name, address, key }) => ({ name, address, key })),
    open: placesOf(ids),
  };
}

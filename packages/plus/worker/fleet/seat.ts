import type { Licence } from '../standing';
import { cheapest, nearest, type Place, placesOf, type Point } from './places';
import type { Placed, Relay } from './relay-store';

/** What a relay is given by its machine, less what keeps a film from waiting. */
const BUSY_BPS = 800_000_000;
/** How much farther a place may be to be better than one with no room, in milliseconds. */
const BUSY_MS = 50;
/** A server only leaves a place for one that is clearly faster. */
const STAY_SHARE = 0.8;
const STAY_MS = 10;
/** How long a server keeps the relays of a place it left, for the visitors whose resolver still
 *  leads there. */
const LEAVE_SECS = 60 * 60;

/** One relay of a place, for a server to measure how far that place is. */
export interface Post {
  id: string;
  address: string;
}

/** Which relays a server goes through, and where they are. */
export interface Seat {
  /** Null while no relay is in use. */
  place: string | null;
  relays: Relay[];
  /** Every place its owner may choose. */
  open: Place[];
  /** Where a server measures, one post for each of those places. */
  posts: Post[];
}

interface Standing extends Post {
  isBusy: boolean;
}

function standingPlaces(relays: readonly Placed[]): Standing[] {
  const there = relays.filter(({ isThere }) => isThere);
  return [...new Set(there.map(({ place }) => place))].flatMap((id) => {
    const here = there.filter(({ place }) => place === id);
    const isBusy = here.every(({ bps }) => bps > BUSY_BPS);
    return here.slice(0, 1).map(({ address }) => ({ id, address, isBusy }));
  });
}

function costOf({ id, isBusy }: Standing, { times, ledTo }: Licence): number {
  const waited = times?.[id] ?? Infinity;
  const felt = id === ledTo ? waited * STAY_SHARE - STAY_MS : waited;
  return isBusy ? felt + BUSY_MS : felt;
}

/** The place that serves a server best by what it measured, null when it measured none of them. */
function fastest(standing: readonly Standing[], licence: Licence): string | null {
  const measured = standing.filter((post) => costOf(post, licence) < Infinity);
  return cheapest(measured, (post) => costOf(post, licence))?.id ?? null;
}

/** Where a server asks from, and when. */
export interface Asking {
  from: Point | null;
  now: number;
}

const asTold = ({ name, address, key, isSealed }: Placed): Relay => ({
  name,
  address,
  key,
  ...(isSealed && { sealed: true }),
});

/** The place the owner of `licence` chose while a relay is there, or the one its server reaches
 *  fastest, or the nearest to where it asks from until it measured. */
export function seatFor(relays: readonly Placed[], licence: Licence, { from, now }: Asking): Seat {
  const standing = standingPlaces(relays);
  const ids = standing.map(({ id }) => id);
  const place =
    ids.find((id) => id === licence.place) ?? fastest(standing, licence) ?? nearest(ids, from);
  const isLeaving = now - licence.movedAt < LEAVE_SECS;
  const kept = new Set([place, licence.ledTo, isLeaving ? licence.cameFrom : null]);
  return {
    place,
    relays: relays.filter((relay) => kept.has(relay.place)).map(asTold),
    open: placesOf(ids),
    posts: standing.map(({ id, address }) => ({ id, address })),
  };
}

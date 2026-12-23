import type { Till } from './billing/till';
import type { Place, Point } from './fleet/places';
import type { Placed, Relay } from './fleet/relay-store';
import type { Post } from './fleet/seat';
import type { Store } from './store';
import type { View } from './view';

/** The relays in use, about where the server is, the zone its own name is in, and where it asks
 *  for the records of that name and for everything else. */
export interface Network {
  zone: string;
  names: string;
  asks: string;
  relays: Placed[];
  from: Point | null;
}

/** What answering a server takes: the licences, the key passes are signed with, the relays, the
 *  till when something is on sale, the time. */
export interface Desk {
  store: Store;
  issuer: CryptoKey;
  network: Network;
  till: Till | null;
  /** Hears who paid for a licence that went from one server to another. */
  onMove: (customer: string) => void;
  now: number;
}

/** Everything a server needs to go through a relay: its pass, the host that was chosen for it
 *  when one was, the domain its owner attached to that host when they did, the relays with the
 *  key each one proves itself with, and what to measure while there is more than one place. */
export interface Way {
  pass: string;
  zone: string;
  host?: string;
  domain?: string;
  names: string;
  relays: Relay[];
  measure?: Measure;
}

/** What a server measures its distance to, one relay in each place, and where it says what it
 *  found. */
export interface Measure {
  to: string;
  posts: Post[];
}

/** Where the relays of a server are: the place its owner chose, null for the nearest, the one
 *  they are in now, and every one there is to choose. */
export interface Whereabouts {
  chosen: string | null;
  at: string | null;
  open: Place[];
}

export interface Admission {
  relay: Way | null;
  licence: (View & { place: Whereabouts }) | null;
}

export type Answer =
  | { status: 200; body: Admission | { key: string } | { url: string } | { noted: true } }
  | { status: 404 | 409 | 429 | 503; body: { error: string } };

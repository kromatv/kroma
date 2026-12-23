import type { Till } from './billing/till';
import type { Place, Point } from './fleet/places';
import type { Placed, Relay } from './fleet/relay-store';
import type { Store } from './store';
import type { View } from './view';

/** The relays in use, about where the server is, the zone its own name is in, and where it asks
 *  for the records of that name. */
export interface Network {
  zone: string;
  names: string;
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
  now: number;
}

/** Everything a server needs to go through a relay: its pass, the host that was chosen for it
 *  when one was, the domain its owner attached to that host when they did, and the relays with
 *  the key each one proves itself with. */
export interface Way {
  pass: string;
  zone: string;
  host?: string;
  domain?: string;
  names: string;
  relays: Relay[];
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
  | { status: 200; body: Admission | { key: string } | { url: string } }
  | { status: 404 | 409 | 429 | 503; body: { error: string } };

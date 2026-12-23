import type { Till } from './billing/till';
import type { Relays } from './schemas';
import type { Store } from './store';
import type { View } from './view';

/** The relays a server may go through, the zone its own name is in, and where it asks for the
 *  records of that name. */
export interface Network {
  zone: string;
  names: string;
  relays: Relays;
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
 *  when one was, the domain its owner attached to that host when they did, and the relays with
 *  the key each one proves itself with. */
export interface Way {
  pass: string;
  zone: string;
  host?: string;
  domain?: string;
  names: string;
  relays: { name: string; address: string; key: string }[];
}

export interface Admission {
  relay: Way | null;
  licence: View | null;
}

export type Answer =
  | { status: 200; body: Admission | { key: string } | { url: string } }
  | { status: 404 | 409 | 429 | 503; body: { error: string } };

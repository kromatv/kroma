import type { Till } from './billing/till';
import type { Store } from './store';
import type { View } from './view';

/** What answering a server takes: the licences, the key passes are signed with, the till when
 *  something is on sale, the time. */
export interface Desk {
  store: Store;
  issuer: CryptoKey;
  till: Till | null;
  now: number;
}

export interface Admission {
  pass: string | null;
  licence: View | null;
}

export type Answer =
  | { status: 200; body: Admission | { key: string } | { url: string } }
  | { status: 404 | 409 | 429; body: { error: string } };

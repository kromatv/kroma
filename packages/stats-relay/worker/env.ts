import type { RateLimit } from '@kromatv/relay-grant';
import type { AccessEnv } from './access-config';
import type { D1Database } from './database';
import type { Store } from './store';

/** What the Worker is bound to. The Cloudflare Access settings are public facts,
 * not credentials: the assertion is signed with a key only Cloudflare holds, so
 * this Worker still ships no secret. All three unset means the administrator
 * route stays shut. */
export interface Env extends AccessEnv {
  STATS_DB: D1Database;
  PING_LIMIT: RateLimit;
  NEW_ID_LIMIT: RateLimit;
}

/** The types a route is written against: its bindings, and what the middleware
 * hands it. */
export interface Collector {
  Bindings: Env;
  Variables: { store: Store; now: number; body: string };
}

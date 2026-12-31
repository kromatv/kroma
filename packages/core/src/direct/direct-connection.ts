import type { KromaClient } from '@kromatv/client';
import type { DirectOutcome } from './connect-direct';
import { type DirectConnectionOptions, type DirectState, DirectWatch } from './direct-watch';

/** A running watch over one client's direct route. `setSignedIn(true)` asks at
 * once and `false` drops the route and stops asking; `setForeground(true)`
 * after `awayMs` or more away asks again, as `recheck()` does at once.
 * `connectNow()` is the person asking: it probes now, with `promptTimeoutMs` to
 * answer the browser's prompt the probe raises. */
export interface DirectConnection {
  state(): DirectState;
  setSignedIn(signedIn: boolean): void;
  setForeground(inFront: boolean): void;
  recheck(): void;
  connectNow(): Promise<DirectOutcome>;
  stop(): void;
}

/** Keep `client` on a direct route whenever one can be proved, and off it
 * whenever it stops answering. Asks on sign-in, when told the network is back,
 * on coming back after `awayMs` (default 1 min) and every `recheckMs` (default
 * 5 min) while on the configured base. Probes inside the house where
 * `permission` says `free`, its default, or says `granted` to a caller the server
 * places on its own network. `connectNow` probes only there, and waits
 * `promptTimeoutMs` (default 60 s) on each probe. */
export function startDirectConnection(
  client: KromaClient,
  options: DirectConnectionOptions,
): DirectConnection {
  const watch = new DirectWatch(client, options);
  return {
    state: () => watch.state(),
    setSignedIn: (signedIn) => watch.setSignedIn(signedIn),
    setForeground: (inFront) => watch.setForeground(inFront),
    recheck: () => void watch.recheck(),
    connectNow: () => watch.connectNow(),
    stop: () => watch.stop(),
  };
}

import type { Concurrency } from './concurrency';
import type { PathParam, PathParams } from './path';
import type { Query } from './query';

/** What a request carries beyond its path and its response schema: the query,
 * the JSON body, and a `RequestInit` for the rare caller that needs an
 * `AbortSignal` or a one-off header. */
export interface RequestOptions {
  query?: Query;
  body?: unknown;
  /** Extra request headers. A header whose value is undefined is not sent, so a
   * caller passes what it has without building the object conditionally. */
  headers?: Readonly<Record<string, string | undefined>>;
  /** Abort this request. Under `concurrency: 'share'` it is ignored: a shared
   * request belongs to every caller waiting on it, and one walking away must not
   * cancel it for the others. */
  signal?: AbortSignal;
  /** `fetch`'s own `cache` mode. `no-cache` asks the server again even when the
   * browser holds a copy it still thinks fresh. */
  cache?: RequestCache;
  /** Let the request go on once the page that sent it is gone, for what a page says as it closes.
   * The older Chromium of a television refuses it across origins. */
  keepalive?: boolean;
  /** What to do when the same request is already in flight. Omitted, requests are
   * independent. `share` hands the in-flight promise to an identical call, which
   * is what a catalogue read wants. `latest` aborts the previous call under the
   * same key before starting this one, which is what a typeahead wants. */
  concurrency?: Concurrency;
  /** Keep the last answer, a list, and ask the server only for one that differs:
   * read again unchanged it is the same array, and a changed one still holds the
   * same object for each entry that did not move. For the long lists a client
   * reads again and again, since each stays in memory. */
  hold?: boolean;
  /** Under `hold`, given the first entry of a list that was never read before, while the rest of
   * it is still being read. */
  first?(entry: unknown): void;
  /** How this endpoint is authenticated. `bearer` (the default, so a forgotten
   * flag fails safe) attaches the session token and spends one silent refresh on
   * a 401. `public` sends no `Authorization` at all and never refreshes: it is
   * what a pre-auth handshake needs, and it is why the token exchange cannot
   * recurse. */
  auth?: AuthMode;
  /** Send this to the configured base, never a direct route: what decides
   * whether a direct route is worth taking cannot be asked down that route. */
  canonical?: boolean;
}

export type AuthMode = 'public' | 'bearer';

/** `params` is required exactly when the path template declares one, and its
 * keys are exactly the names the template spells. */
export type PathArgs<P extends string> = [PathParam<P>] extends [never]
  ? [options?: RequestOptions]
  : [options: RequestOptions & { params: PathParams<P> }];

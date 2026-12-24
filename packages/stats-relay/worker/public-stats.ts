import type { Context } from 'hono';
import { aggregate } from './aggregate';
import type { Collector } from './env';

// Long enough that the page is cheap, short enough that a new install sees
// itself the day after it settles.
const STATS_MAX_AGE = 3600;

// Cloudflare does not cache a Worker's own response on the strength of its
// headers, so without this every reader of the page costs a full table read and
// a fresh aggregate. Declared locally, like the D1 binding: `caches.default` is
// Cloudflare's and this repo installs no workers types. Absent under the test
// runner, where the route simply answers from the store.
declare global {
  interface CacheStorage {
    default?: Cache;
  }
}

/** `GET /v1/stats`: the published aggregate, from the edge while it is fresh. */
export async function publicStats(c: Context<Collector>): Promise<Response> {
  const cache = globalThis.caches?.default;
  const cached = await cache?.match(c.req.raw);
  if (cached) {
    return cached;
  }

  const store = c.get('store');
  const [rows, history] = await Promise.all([store.all(), store.daily()]);
  const answer = c.json(aggregate(rows, history, c.get('now')), 200, {
    'access-control-allow-origin': '*',
    'cache-control': `public, max-age=${STATS_MAX_AGE}`,
  });
  await cache?.put(c.req.raw, answer.clone());
  return answer;
}

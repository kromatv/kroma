// KROMA statistics collector: a Cloudflare Worker at stats.kroma.tv. It answers
// one question, "how many KROMA servers are running, and how many devices do
// they serve", from the heartbeat each install sends once a day unless its
// operator has switched anonymous statistics off. Nothing here is sent by an
// app: a KROMA client talks to its own server and to nothing else.
//
// Routes:
//   POST /v1/ping   { schema, id, version, ... }  -> { ok }
//   GET  /v1/stats                                -> the published aggregate
//   GET  /health                                  -> is the database reachable
//
// The id in a ping is an opaque token the install minted for itself. It is the
// whole authorisation, it authorises writing one row, and it is never joined to
// an address: the country below is read from Cloudflare's edge and the address
// is dropped with the request.

import { logFailure, unhandled } from '@kromatv/relay-grant';
import { type Context, Hono } from 'hono';
import { verify } from './access';
import { configFrom } from './access-config';
import { aggregate } from './aggregate';
import { countedBody } from './counted-body';
import { d1Store } from './d1-store';
import type { Collector, Env } from './env';
import { forgetInstall, takePing } from './install-routes';
import { publicStats } from './public-stats';
import type { Store } from './store';
import { sweep } from './sweep';

// Never cached, never shared across origins, and never served over anything but
// the HTTPS the custom domain enforces.
const PRIVATE_HEADERS = {
  'cache-control': 'no-store, private',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'referrer-policy': 'no-referrer',
  vary: 'Cf-Access-Jwt-Assertion, Cookie',
} as const;

// Access presents its assertion as a header on a service call and as a cookie in
// a browser session. Both are the same token.
function assertion(request: Request): string | undefined {
  const header = request.headers.get('cf-access-jwt-assertion');
  if (header) {
    return header;
  }
  const cookie = String(request.headers.get('cookie'));
  return /(?:^|;\s*)CF_Authorization=([^;]+)/.exec(cookie)?.[1];
}

// Reachable or not, answered rather than thrown: an unreachable database is
// the question this route exists to answer, not an unhandled error to log.
async function health(c: Context<Collector>): Promise<Response> {
  try {
    await c.get('store').daily();
    return c.json({ ok: true });
  } catch (error) {
    logFailure('stats.unhealthy', error);
    return c.json({ ok: false }, 503);
  }
}

// Everything an administrator may see beyond the public page: the same
// aggregate, plus what the nightly sweep set aside.
// Deliberately still not rows. Per-install data is read from D1 against the
// Cloudflare account, which is a different door with a different key.
async function adminStats(c: Context<Collector>): Promise<Response> {
  const config = configFrom(c.env);
  if (!config) {
    return c.json(
      { error: 'no administrator is configured for this collector' },
      503,
      PRIVATE_HEADERS,
    );
  }
  const verdict = await verify(assertion(c.req.raw), config, { nowMs: Date.now() });
  if (!verdict.ok) {
    console.error(JSON.stringify({ event: 'stats.access_denied', reason: verdict.reason }));
    return c.json({ error: verdict.reason }, verdict.status, PRIVATE_HEADERS);
  }

  const store = c.get('store');
  const [rows, history] = await Promise.all([store.all(), store.daily()]);
  const seen = {
    ...aggregate(rows, history, c.get('now')),
    stored: rows.length,
    flagged: rows.filter((row) => row.flagged).length,
    viewer: verdict.email,
  };
  return c.json(seen, 200, PRIVATE_HEADERS);
}

/**
 * The routes, over whichever store the caller supplies. Production hands in the
 * D1 one; a test hands in an in-memory one, so every route is exercised for
 * real rather than through a mock of the database.
 */
export function createApp(storeFor: (env: Env) => Store) {
  const app = new Hono<Collector>();
  app.onError(unhandled('stats.unhandled'));
  app.notFound((c) => c.json({ error: 'not found' }, 404));

  app.use('*', async (c, next) => {
    c.set('store', storeFor(c.env));
    c.set('now', Math.floor(Date.now() / 1000));
    await next();
  });
  app.use('/v1/*', countedBody);

  app.get('/health', (c) => health(c));
  app.post('/v1/ping', takePing);
  app.post('/v1/forget', forgetInstall);
  app.get('/v1/admin/stats', (c) => adminStats(c));
  app.get('/v1/stats', publicStats);
  return app;
}

const app = createApp((env) => d1Store(env.STATS_DB));

export default {
  fetch: app.fetch,
  async scheduled(_event: unknown, env: Env): Promise<void> {
    await sweep(d1Store(env.STATS_DB), Math.floor(Date.now() / 1000));
  },
};

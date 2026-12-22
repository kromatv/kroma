import { bounded, jsonBody, networkOf, type RateLimit, unhandled } from '@kromatv/relay-grant';
import { type Context, Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { type BillingEnv, billingRoutes, tillOf } from './billing/billing-routes';
import { dayOf } from './calendar';
import { doorRoutes } from './door/door-routes';
import { d1Keyring } from './door/keyring';
import type { DoorEnv } from './door/session';
import { opened } from './envelope';
import { signingKey } from './identity';
import { operatorRoutes } from './operator/operator-routes';
import { settle } from './relays';
import {
  RelayEnvelope,
  Relays,
  Report,
  REPORT_WINDOW_SECS,
  REQUEST_WINDOW_SECS,
  ServerEnvelope,
  ServerRequest,
} from './schemas';
import { answer } from './servers';
import { d1Store, type Store } from './store';

export interface Env extends DoorEnv, BillingEnv {
  RELAYS: unknown;
  RELAY_ZONE: string;
  CALLER_LIMIT: RateLimit;
}

type Served = Context<{ Bindings: Env }>;

const MAX_SERVER_BYTES = 4 * 1024;
const MAX_REPORT_BYTES = 1024 * 1024;

const DAY_SECS = 24 * 60 * 60;
const KEEP_TRAFFIC_SECS = 62 * DAY_SECS;
const KEEP_REPORTS_SECS = REPORT_WINDOW_SECS + DAY_SECS;
const KEEP_MOVES_SECS = 31 * DAY_SECS;
const KEEP_ENDED_SECS = 365 * DAY_SECS;

const nowSecs = () => Math.floor(Date.now() / 1000);

async function isFlooding(c: Served): Promise<boolean> {
  const key = networkOf(c.req.header('cf-connecting-ip') ?? 'unknown');
  const { success } = await c.env.CALLER_LIMIT.limit({ key });
  return !success;
}

const networkFrom = ({ RELAY_ZONE, PUBLIC_URL, RELAYS }: Env) => ({
  zone: RELAY_ZONE,
  names: new URL('/v1/name', PUBLIC_URL).href,
  relays: Relays.parse(RELAYS),
});

function serverRoutes(storeFor: (env: Env) => Store) {
  const routes = new Hono<{ Bindings: Env }>();
  routes.post('/', bounded(MAX_SERVER_BYTES), jsonBody(ServerEnvelope), async (c) => {
    if (await isFlooding(c)) {
      return c.json({ error: 'too-many-requests' }, 429);
    }
    const now = nowSecs();
    const { server, payload: text, signature } = c.req.valid('json');
    const asked = await opened({
      publicKey: server,
      purpose: 'plus',
      text,
      signature,
      schema: ServerRequest,
    });
    if (asked?.to !== new URL(c.env.PUBLIC_URL).host) {
      return c.json({ error: 'not-signed' }, 401);
    }
    if (Math.abs(now - asked.ts) > REQUEST_WINDOW_SECS) {
      return c.json({ error: 'clock', now }, 400);
    }
    const issuer = await signingKey(c.env.PASS_SEED);
    const network = networkFrom(c.env);
    const desk = { store: storeFor(c.env), issuer, network, till: tillOf(c.env), now };
    const { status, body } = await answer(desk, server, asked);
    return c.json(body, status);
  });
  return routes;
}

function relayRoutes(storeFor: (env: Env) => Store) {
  const routes = new Hono<{ Bindings: Env }>();
  routes.post('/usage', bounded(MAX_REPORT_BYTES), jsonBody(RelayEnvelope), async (c) => {
    const now = nowSecs();
    const { relay, payload: text, signature } = c.req.valid('json');
    const publicKey = Relays.parse(c.env.RELAYS).get(relay)?.key;
    const report = publicKey
      ? await opened({ publicKey, purpose: 'usage', text, signature, schema: Report })
      : null;
    if (!report) {
      return c.json({ error: 'not-signed' }, 401);
    }
    if (report.ts < now - REPORT_WINDOW_SECS || report.ts > now + REQUEST_WINDOW_SECS) {
      return c.json({ error: 'clock', now }, 400);
    }
    return c.json({ limits: await settle(storeFor(c.env), { relay, report }, now) });
  });
  return routes;
}

const httpsOnly = createMiddleware(async (c, next) =>
  c.req.header('x-forwarded-proto') === 'http'
    ? c.redirect(c.req.url.replace(/^http:/, 'https:'), 308)
    : next(),
);

/** The routes, over whichever store the caller supplies. */
export function createApp(storeFor: (env: Env) => Store) {
  const app = new Hono<{ Bindings: Env }>();

  app.onError(unhandled('plus.unhandled'));
  app.notFound((c) => c.json({ error: 'not found' }, 404));
  app.use('*', async (c, next) => {
    await next();
    if (!c.res.headers.has('cache-control')) {
      c.header('cache-control', 'no-store, no-transform');
    }
  });
  app.use('*', httpsOnly);

  app.get('/health', async (c) => {
    await Promise.all([storeFor(c.env).metered([], dayOf(nowSecs())), signingKey(c.env.PASS_SEED)]);
    return c.json({ ok: true });
  });
  app.route('/v1/server', serverRoutes(storeFor));
  app.route('/v1/relay', relayRoutes(storeFor));
  app.route('/v1', billingRoutes());
  app.route('/operator/door', doorRoutes());
  app.route('/operator', operatorRoutes());
  return app;
}

/** The nightly sweep: forgets the traffic of the months before last, the reports no relay
 *  sends again, the moves that no longer count and the licences that ended a year ago. */
export async function sweep(store: Store, now: number): Promise<void> {
  await store.prune({
    day: dayOf(now - KEEP_TRAFFIC_SECS),
    report: now - KEEP_REPORTS_SECS,
    move: now - KEEP_MOVES_SECS,
    ended: now - KEEP_ENDED_SECS,
  });
}

const app = createApp((env) => d1Store(env.PLUS_DB));

export default {
  fetch: app.fetch,
  async scheduled(_event: unknown, env: Env): Promise<void> {
    const now = nowSecs();
    await sweep(d1Store(env.PLUS_DB), now);
    await d1Keyring(env.PLUS_DB).prune(now);
  },
};

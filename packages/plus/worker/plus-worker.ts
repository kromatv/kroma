import { bounded, jsonBody, quietly, unhandled } from '@kromatv/relay-grant';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { type BillingEnv, billingRoutes, stockPortal, tillOf } from './billing/billing-routes';
import { orderRoutes } from './billing/order-routes';
import { dayOf } from './calendar';
import { atPace } from './caller-pace';
import { doorRoutes } from './door/door-routes';
import { d1Keyring } from './door/keyring';
import type { DoorEnv } from './door/session';
import { opened } from './envelope';
import { type FleetEnv, tendFleet } from './fleet/fleet';
import { type Point, pointOf } from './fleet/places';
import { programLine } from './fleet/program';
import { relayStore } from './fleet/relay-store';
import { heard } from './heard';
import { signingKey } from './identity';
import { postmanOf } from './mail/postman';
import { type NameEnv, nameRoutes } from './names/name-routes';
import { follow, sweepNames } from './names/names';
import { leadToRelays } from './names/relay-name';
import { operatorRoutes } from './operator/operator-routes';
import { lookFromOutside } from './outside/outside';
import { d1Links } from './recovery/links';
import { tellBuyer } from './recovery/moved';
import { recoveryRoutes } from './recovery/recovery-routes';
import { settle } from './relays';
import {
  RelayEnvelope,
  Report,
  REPORT_WINDOW_SECS,
  REQUEST_WINDOW_SECS,
  ServerEnvelope,
  ServerRequest,
} from './schemas';
import { answer } from './servers';
import { d1Store, type Store } from './store';

export type Env = DoorEnv & BillingEnv & NameEnv & FleetEnv;

const MAX_SERVER_BYTES = 4 * 1024;
const MAX_REPORT_BYTES = 1024 * 1024;

/** When `wrangler.jsonc` has the relays looked after. */
const FLEET_CRON = '*/5 * * * *';
const DAY_SECS = 24 * 60 * 60;
const KEEP_TRAFFIC_SECS = 62 * DAY_SECS;
const KEEP_REPORTS_SECS = REPORT_WINDOW_SECS + DAY_SECS;
const KEEP_MOVES_SECS = 31 * DAY_SECS;
const KEEP_ENDED_SECS = 365 * DAY_SECS;

const nowSecs = () => Math.floor(Date.now() / 1000);

const networkFrom = async (
  { RELAY_ZONE, PUBLIC_URL, PLUS_DB }: Env,
  from: Point | null,
  now: number,
) => ({
  from,
  zone: RELAY_ZONE,
  names: new URL('/v1/name', PUBLIC_URL).href,
  asks: new URL('/v1/server', PUBLIC_URL).href,
  relays: await relayStore(PLUS_DB).inUse(now),
});

function serverRoutes(storeFor: (env: Env) => Store) {
  const routes = new Hono<{ Bindings: Env }>();
  routes.post('/', bounded(MAX_SERVER_BYTES), jsonBody(ServerEnvelope), atPace, async (c) => {
    const now = nowSecs();
    const envelope = c.req.valid('json');
    const asked = await heard(c, { envelope, purpose: 'plus', schema: ServerRequest, now });
    if (asked instanceof Response) {
      return asked;
    }
    const till = tillOf(c.env);
    const desk = {
      store: storeFor(c.env),
      issuer: await signingKey(c.env.PASS_SEED),
      network: await networkFrom(c.env, pointOf(c.req.raw), now),
      till,
      onMove: (customer: string) => {
        const told = till && tellBuyer(till, postmanOf(c.env.EMAIL), customer);
        c.executionCtx.waitUntil(quietly('plus.moved', Promise.resolve(told)));
      },
      now,
    };
    const { status, body } = await answer(desk, envelope.server, asked);
    await follow(c.env, asked.act === 'activate' ? null : envelope.server, now);
    return c.json(body, status);
  });
  return routes;
}

function relayRoutes(storeFor: (env: Env) => Store) {
  const routes = new Hono<{ Bindings: Env }>();
  routes.get('/program', (c) => {
    const line = programLine(c.env.RELAY_PROGRAM);
    return line ? c.text(line) : c.notFound();
  });
  routes.post('/usage', bounded(MAX_REPORT_BYTES), jsonBody(RelayEnvelope), async (c) => {
    const now = nowSecs();
    const { relay, payload: text, signature } = c.req.valid('json');
    const relays = relayStore(c.env.PLUS_DB);
    const publicKey = await relays.keyOf(relay);
    const report = publicKey
      ? await opened({ publicKey, purpose: 'usage', text, signature, schema: Report })
      : null;
    if (!report) {
      return c.json({ error: 'not-signed' }, 401);
    }
    if (report.ts < now - REPORT_WINDOW_SECS || report.ts > now + REQUEST_WINDOW_SECS) {
      return c.json({ error: 'clock', now }, 400);
    }
    const carried = report.usage.reduce((total, { bytes }) => total + bytes, 0);
    await relays.heard(relay, carried, now);
    return c.json({ limits: await settle(storeFor(c.env), { relay, report }, now) });
  });
  return routes;
}

const httpsOnly = createMiddleware(async (c, next) =>
  c.req.header('x-forwarded-proto') === 'http'
    ? c.redirect(c.req.url.replace(/^http:/, 'https:'), 308)
    : await next(),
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

  app.get('/', (c) => c.redirect(c.env.SITE_URL, 302));
  app.get('/health', async (c) => {
    await Promise.all([storeFor(c.env).metered([], dayOf(nowSecs())), signingKey(c.env.PASS_SEED)]);
    return c.json({ ok: true });
  });
  app.route('/v1/server', serverRoutes(storeFor));
  app.route('/v1/name', nameRoutes());
  app.route('/v1/relay', relayRoutes(storeFor));
  app.route('/v1/orders', orderRoutes());
  app.route('/v1/recovery', recoveryRoutes());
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
  async scheduled({ cron }: { cron?: string }, env: Env): Promise<void> {
    const now = nowSecs();
    if (cron === FLEET_CRON) {
      await leadToRelays(env, now);
      await tendFleet(env, now);
      return;
    }
    await sweep(d1Store(env.PLUS_DB), now);
    await sweepNames(env, now);
    await d1Keyring(env.PLUS_DB).prune(now);
    await d1Links(env.PLUS_DB).prune(now);
    await stockPortal(env);
    await lookFromOutside(env, now);
  },
};

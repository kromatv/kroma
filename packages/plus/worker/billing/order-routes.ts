import { bounded, jsonBody } from '@kromatv/relay-grant';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { z } from 'zod';
import { atPace, type PaceEnv } from '../caller-pace';
import { PlanId } from '../plans';
import { type BillingEnv, booksOf, tillOf } from './billing-routes';
import { OrderId, readOrder } from './orders';
import { purchasePage } from './sessions';

const MAX_BYTES = 1024;

const Wanted = z.object({ plan: PlanId });
const Known = z.object({ order: OrderId });

const nowSecs = () => Math.floor(Date.now() / 1000);

/** What the site asks on behalf of whoever reads it: the page that sells a plan with no server
 *  named, and what became of a purchase. No other site may ask. */
export function orderRoutes() {
  const routes = new Hono<{ Bindings: BillingEnv & PaceEnv }>();
  routes.use(
    cors({
      origin: (_origin, c) => new URL(c.env.SITE_URL).origin,
      allowMethods: ['POST'],
      allowHeaders: ['content-type'],
    }),
    atPace,
    bounded(MAX_BYTES),
  );

  routes.post('/', jsonBody(Wanted), async (c) => {
    const till = tillOf(c.env);
    const offer = till?.offers.get(c.req.valid('json').plan);
    if (!till || !offer) {
      return c.json({ error: 'not-on-sale' }, 409);
    }
    const { stripe, site, market } = till;
    const purchase = { server: null, offer, seller: market.seller, site, now: nowSecs() };
    return c.json({ url: await purchasePage(stripe, purchase) });
  });

  routes.post('/state', jsonBody(Known), async (c) => {
    const till = tillOf(c.env);
    const asked = { id: c.req.valid('json').order, now: nowSecs() };
    const order = till && (await readOrder(till, booksOf(c.env), asked));
    return order ? c.json(order) : c.json({ error: 'unknown-order' }, 404);
  });
  return routes;
}

import { jsonBody } from '@kromatv/relay-grant';
import { Hono } from 'hono';
import { z } from 'zod';
import type { PaceEnv } from '../caller-pace';
import { fromSite } from '../from-site';
import { Lang } from '../mail/words';
import { SoldPlanId } from '../plans';
import { type BillingEnv, booksOf, tillOf } from './billing-routes';
import { Every } from './offers';
import { OrderId, readOrder } from './orders';
import { purchasePage } from './sessions';
import { priceOf } from './till';

const Wanted = z.object({
  plan: SoldPlanId,
  every: Every.default('year'),
  lang: Lang.default('en'),
});
const Known = z.object({ order: OrderId });

const nowSecs = () => Math.floor(Date.now() / 1000);

/** What the site asks on behalf of whoever reads it: the page that sells a plan with no server
 *  named, and what became of a purchase. */
export function orderRoutes() {
  const routes = new Hono<{ Bindings: BillingEnv & PaceEnv }>();
  routes.use(fromSite);

  routes.post('/', jsonBody(Wanted), async (c) => {
    const { lang, ...wanted } = c.req.valid('json');
    const till = tillOf(c.env);
    const now = nowSecs();
    const price = till && (await priceOf(till, wanted, now));
    if (!till || !price) {
      return c.json({ error: 'not-on-sale' }, 409);
    }
    const { stripe, site, market } = till;
    const purchase = { counter: { lang }, price, seller: market.seller, site, now };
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

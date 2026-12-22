import { jsonBody, quietly } from '@kromatv/relay-grant';
import { Hono } from 'hono';
import { z } from 'zod';
import { type BillingEnv, tillOf } from '../billing/billing-routes';
import type { PaceEnv } from '../caller-pace';
import { fromSite } from '../from-site';
import { postmanOf } from '../mail/postman';
import { Lang } from '../mail/words';
import { d1Links, Token } from './links';
import { sendLinks } from './lost-key';

const Lost = z.object({ email: z.email().max(254), lang: Lang });
const Held = z.object({ token: Token });

const nowSecs = () => Math.floor(Date.now() / 1000);

/** What somebody who lost their licence key asks: a link by email, then the new key it makes.
 *  The first answer is the same for every address, and comes before anything is looked up, so it
 *  tells nobody who bought a licence. */
export function recoveryRoutes() {
  const routes = new Hono<{ Bindings: BillingEnv & PaceEnv }>();
  routes.use(fromSite);

  routes.post('/', jsonBody(Lost), (c) => {
    const till = tillOf(c.env);
    if (till) {
      const { stripe, site } = till;
      const links = d1Links(c.env.PLUS_DB);
      const desk = { stripe, links, post: postmanOf(c.env.EMAIL), site, now: nowSecs() };
      const errand = sendLinks(desk, c.req.valid('json'));
      c.executionCtx.waitUntil(quietly('plus.recovery', errand));
    }
    return c.json({}, 202);
  });

  routes.post('/key', jsonBody(Held), async (c) => {
    const key = await d1Links(c.env.PLUS_DB).spend(c.req.valid('json').token, nowSecs());
    return key ? c.json({ key }) : c.json({ error: 'spent' }, 404);
  });
  return routes;
}

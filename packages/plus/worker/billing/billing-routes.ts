import { quietly } from '@kromatv/relay-grant';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import type { D1Database } from '../database';
import { boughtLetter } from '../mail/letter';
import { type EmailSender, type Postman, postmanOf } from '../mail/postman';
import { marketOf, Purchased, turnAway } from './market';
import { offersOf, priceList, unheld } from './offers';
import { offerChanges } from './portal';
import { type Books, writeDown } from './paid-licences';
import { endWhatPaid } from './refunds';
import { RoomTb, withRoom } from './room';
import { SHOP } from './shop-mark';
import { isFromStripe } from './signature';
import { stripeWith } from './stripe';
import { readPaid } from './subscriptions';
import type { Till } from './till';

/** What selling is configured with. Without a key, nothing is on sale and nothing is heard. */
export interface BillingEnv {
  PLUS_DB: D1Database;
  EMAIL: EmailSender;
  PASS_SEED: string;
  PUBLIC_URL: string;
  SITE_URL: string;
  ORDERS_URL: string;
  PORTAL?: string;
  OFFERS?: unknown;
  ROOM_TB?: unknown;
  SELLER?: unknown;
  SOLD_IN?: unknown;
  STRIPE_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
}

const MAX_EVENT_BYTES = 256 * 1024;
const PRICES_MAX_AGE = 60;

const nowSecs = () => Math.floor(Date.now() / 1000);

const Announced = z.union([
  z.object({
    type: z.string().startsWith('customer.subscription.'),
    data: z.object({
      object: z.object({ id: z.string(), metadata: z.object({ shop: z.literal(SHOP) }) }),
    }),
  }),
  z.object({
    type: z.literal('checkout.session.completed'),
    data: z.object({ object: Purchased }),
  }),
  z.object({
    type: z.literal('charge.refunded'),
    data: z.object({
      object: z.object({ refunded: z.literal(true), payment_intent: z.string() }),
    }),
  }),
  z.object({
    type: z.literal('charge.dispute.created'),
    data: z.object({ object: z.object({ payment_intent: z.string() }) }),
  }),
]);
type Announced = z.infer<typeof Announced>;

const isTestKey = (key: string) => /^[a-z]+_test_/.test(key);

/** The till a Worker's settings make, or `null` when it sells nothing. A test key takes cards
 *  anyone can type, so it sells on this machine and nowhere else. */
export function tillOf(env: BillingEnv): Till | null {
  const { STRIPE_KEY: key, SITE_URL: site, ORDERS_URL: orders, PORTAL: portal } = env;
  const offers = offersOf(env.OFFERS);
  const isLocal = new URL(env.PUBLIC_URL).hostname === 'localhost';
  if (!key || offers.size === 0 || (isTestKey(key) && !isLocal)) {
    return null;
  }
  const room = { db: env.PLUS_DB, roomTb: RoomTb.parse(env.ROOM_TB) };
  const buyable = (now: number) => withRoom(unheld(offers), room, now);
  return { stripe: stripeWith(key), offers, buyable, market: marketOf(env), site, orders, portal };
}

/** Puts the plans that are not held, and no other, on the page where a buyer changes plan. */
export async function stockPortal(env: BillingEnv): Promise<void> {
  const till = tillOf(env);
  if (till?.portal) {
    const { stripe, portal, offers } = till;
    await quietly('plus.portal', offerChanges(stripe, portal, unheld(offers)));
  }
}

/** The books a Worker's settings open. */
export const booksOf = ({ PLUS_DB: db, PASS_SEED: seed }: BillingEnv): Books => ({ db, seed });

interface Office {
  till: Till;
  books: Books;
  post: Postman;
}

async function welcome({ till, post }: Office, purchased: Purchased): Promise<void> {
  const { id, metadata, customer_details: buyer } = purchased;
  if (metadata.lang && buyer.email) {
    const letter = boughtLetter(metadata.lang, `${till.site}/thanks?order=${id}`);
    await quietly('plus.letter', post(buyer.email, letter));
  }
}

async function follow({ data }: Announced, office: Office): Promise<void> {
  const { till, books } = office;
  if ('payment_intent' in data.object) {
    await endWhatPaid(till.stripe, data.object.payment_intent);
    return;
  }
  const now = nowSecs();
  if ('customer_details' in data.object) {
    if (!(await turnAway(till, data.object, now))) {
      await welcome(office, data.object);
    }
    return;
  }
  const paid = await readPaid(till.stripe, data.object.id, till.offers);
  if (paid) {
    await writeDown(books, paid, now);
  }
}

/** The price list anyone may read, with the countries it is for, and the address Stripe announces payments to. */
export function billingRoutes() {
  const routes = new Hono<{ Bindings: BillingEnv }>();

  routes.get('/plans', async (c) => {
    const till = tillOf(c.env);
    c.header('cache-control', `public, max-age=${PRICES_MAX_AGE}`);
    c.header('access-control-allow-origin', '*');
    return c.json({
      plans: till ? priceList(till.offers, await till.buyable(nowSecs())) : [],
      soldIn: till ? till.market.countries : [],
    });
  });

  routes.post('/stripe', bodyLimit({ maxSize: MAX_EVENT_BYTES }), async (c) => {
    const till = tillOf(c.env);
    const secret = c.env.STRIPE_WEBHOOK_SECRET;
    if (!till || !secret) {
      return c.json({ error: 'not-on-sale' }, 503);
    }
    const delivery = { body: await c.req.text(), header: c.req.header('stripe-signature') ?? '' };
    if (!(await isFromStripe(delivery, secret, nowSecs()))) {
      return c.json({ error: 'not-signed' }, 401);
    }
    const announced = Announced.safeParse(JSON.parse(delivery.body));
    if (announced.success) {
      const office = { till, books: booksOf(c.env), post: postmanOf(c.env.EMAIL) };
      await follow(announced.data, office);
    }
    return c.json({ received: true });
  });
  return routes;
}

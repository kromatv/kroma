import { monthStart } from '../calendar';
import type { Answer, Desk } from '../desk';
import type { SoldPlanId } from '../plans';
import { viewOf } from '../view';
import type { Market } from './market';
import type { Every, Offers } from './offers';
import { managementPage, purchasePage } from './sessions';
import type { Stripe } from './stripe';
import { readSubscription } from './subscriptions';

/** What selling takes: Stripe, what is sold and which of it there is still room for, who sells it
 *  and where, the site a buyer comes back to, the page where anyone who paid finds their own
 *  orders, and what a buyer may change there, the account's default when left out. */
export interface Till {
  stripe: Stripe;
  offers: Offers;
  buyable: (now: number) => Promise<Offers>;
  market: Market;
  site: string;
  orders: string;
  portal?: string;
}

/** What somebody wants to buy, and how often they want to pay for it. */
export interface Wanted {
  plan: SoldPlanId;
  every: Every;
}

/** The price at Stripe of what is wanted, `undefined` while it is not for sale. */
export async function priceOf(
  { buyable }: Till,
  { plan, every }: Wanted,
  now: number,
): Promise<string | undefined> {
  return (await buyable(now)).get(plan)?.[every]?.price;
}

/** Answers where `server`'s administrator buys what they want. A server whose licence still runs
 *  has nothing to buy. */
export async function buy(
  { store, till, now }: Desk,
  server: string,
  wanted: Wanted,
): Promise<Answer> {
  const price = till && (await priceOf(till, wanted, now));
  if (!till || !price) {
    return { status: 409, body: { error: 'not-on-sale' } };
  }
  const held = await store.heldBy(server, monthStart(now));
  if (held && viewOf(held, now).standing.state !== 'ended') {
    return { status: 409, body: { error: 'already-licensed' } };
  }
  const { stripe, site, market } = till;
  const purchase = { counter: { server }, price, seller: market.seller, site, now };
  return { status: 200, body: { url: await purchasePage(stripe, purchase) } };
}

/** Answers where the buyer of `server`'s licence manages it. Only the server it was bought from
 *  is sent to that buyer's own page: a licence that moved may be with somebody else. */
export async function manage({ store, till, now }: Desk, server: string): Promise<Answer> {
  const subscription = (await store.heldBy(server, monthStart(now)))?.licence.subscription;
  if (!till || !subscription) {
    return { status: 409, body: { error: 'not-paid-here' } };
  }
  const { stripe, site, orders, portal } = till;
  const { customer, metadata } = await readSubscription(stripe, subscription);
  const url =
    metadata.server === server ? await managementPage(stripe, { customer, site, portal }) : orders;
  return { status: 200, body: { url } };
}

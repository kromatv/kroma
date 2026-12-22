import { monthStart } from '../calendar';
import type { Answer, Desk } from '../desk';
import type { PlanId } from '../plans';
import { viewOf } from '../view';
import type { Offers } from './offers';
import { managementPage, purchasePage } from './sessions';
import type { Stripe } from './stripe';

/** What selling takes: Stripe, what is on sale, and the site a buyer comes back to. */
export interface Till {
  stripe: Stripe;
  offers: Offers;
  site: string;
}

/** Answers where `server`'s administrator buys a year of `plan`. A server whose licence still
 *  runs has nothing to buy. */
export async function buy(
  { store, till, now }: Desk,
  server: string,
  plan: PlanId,
): Promise<Answer> {
  const offer = till?.offers.get(plan);
  if (!till || !offer) {
    return { status: 409, body: { error: 'not-on-sale' } };
  }
  const held = await store.heldBy(server, monthStart(now));
  if (held && viewOf(held, now).standing.state !== 'ended') {
    return { status: 409, body: { error: 'already-licensed' } };
  }
  const { stripe, site } = till;
  return { status: 200, body: { url: await purchasePage(stripe, { server, offer, site, now }) } };
}

/** Answers where the buyer of `server`'s licence manages it. */
export async function manage({ store, till, now }: Desk, server: string): Promise<Answer> {
  const customer = (await store.heldBy(server, monthStart(now)))?.licence.customer;
  if (!till || !customer) {
    return { status: 409, body: { error: 'not-paid-here' } };
  }
  const { stripe, site } = till;
  return { status: 200, body: { url: await managementPage(stripe, { customer, site }) } };
}

import { z } from 'zod';
import type { SoldPlanId } from '../plans';
import type { Offers } from './offers';
import { portalForm } from './portal';
import { type Currencies, priced, type Shelved } from './shelf';
import { SHOP } from './shop-mark';
import { listOf, type Stripe, VERSION } from './stripe';

const EVENTS = [
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'checkout.session.completed',
  'charge.refunded',
  'charge.dispute.created',
];

/** What a shop is opened with: what a year of each plan costs, in cents, the same in each of its
 *  currencies, and the addresses of this Worker and of the site. Whoever pays in another
 *  currency pays the first one converted. */
export interface Shelf {
  prices: ReadonlyMap<SoldPlanId, number>;
  currencies: Currencies;
  service: string;
  site: string;
}

/** What the Worker is then configured with. `secret` is `null` when Stripe already announced
 *  payments here: it shows an endpoint's secret once, when it is made. */
export interface Shop {
  offers: Offers;
  portal: string;
  orders: string;
  secret: string | null;
}

const Portal = z.object({ id: z.string(), login_page: z.object({ url: z.string() }) });
const Marked = z.object({ id: z.string(), metadata: z.record(z.string(), z.string()).nullable() });
const Endpoint = z.object({ id: z.string(), url: z.string(), secret: z.string().optional() });

async function openPortal(stripe: Stripe, plans: readonly Shelved[], site: string) {
  const path = '/billing_portal/configurations';
  const { data } = await stripe({
    method: 'GET',
    path,
    form: { active: 'true', limit: '100' },
    schema: listOf(Marked),
  });
  const held = data.find(({ metadata }) => metadata?.shop === SHOP);
  const items = plans.map(({ product, offer: { price } }) => ({ product, price }));
  const { id, login_page } = await stripe({
    method: 'POST',
    path: held ? `${path}/${held.id}` : path,
    form: { 'metadata[shop]': SHOP, ...portalForm(items, site) },
    schema: Portal,
  });
  return { portal: id, orders: login_page.url };
}

async function listen(stripe: Stripe, service: string): Promise<string | null> {
  const path = '/webhook_endpoints';
  const url = `${service}/v1/stripe`;
  const events = Object.fromEntries(EVENTS.map((event, at) => [`enabled_events[${at}]`, event]));
  const { data } = await stripe({
    method: 'GET',
    path,
    form: { limit: '100' },
    schema: listOf(Endpoint),
  });
  const held = data.find((endpoint) => endpoint.url === url);
  const { secret } = await stripe({
    method: 'POST',
    path: held ? `${path}/${held.id}` : path,
    form: held ? events : { url, api_version: VERSION, ...events },
    schema: Endpoint,
  });
  return secret ?? null;
}

/** Puts the plans, the page where a buyer manages their subscription and the announcements of
 *  payments in place in a Stripe account. Done again, it changes what differs and adds nothing. */
export async function openShop(stripe: Stripe, shelf: Shelf): Promise<Shop> {
  const { prices, currencies, service, site } = shelf;
  const plans = await Promise.all(Array.from(prices, (one) => priced(stripe, one, currencies)));
  const offers = new Map(plans.map(({ plan, offer }) => [plan, offer]));
  const { portal, orders } = await openPortal(stripe, plans, site);
  return { offers, portal, orders, secret: await listen(stripe, service) };
}

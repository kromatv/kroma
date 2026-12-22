import { z } from 'zod';
import type { PlanId } from '../plans';
import type { Offers } from './offers';
import { portalForm } from './portal';
import { type Stripe, VERSION } from './stripe';

const EVENTS = [
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'checkout.session.completed',
  'charge.refunded',
  'charge.dispute.created',
];
const MARK = 'kroma-plus';

/** What a shop is opened with: what a year of each plan costs, in cents, and the addresses of
 *  this Worker and of the site. */
export interface Shelf {
  prices: ReadonlyMap<PlanId, number>;
  currency: string;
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

const listOf = <T extends z.ZodType>(item: T) => z.object({ data: z.array(item) });

const Id = z.object({ id: z.string() });
const Price = z.object({
  id: z.string(),
  unit_amount: z.number().nullable(),
  currency: z.string(),
});
const Portal = z.object({ id: z.string(), login_page: z.object({ url: z.string() }) });
const Marked = z.object({ id: z.string(), metadata: z.record(z.string(), z.string()).nullable() });
const Endpoint = z.object({ id: z.string(), url: z.string(), secret: z.string().optional() });

const productOf = (plan: PlanId) => `kroma-${plan}`;

async function shelve(stripe: Stripe, plan: PlanId): Promise<void> {
  const id = productOf(plan);
  const { data } = await stripe({
    method: 'GET',
    path: '/products',
    form: { 'ids[0]': id },
    schema: listOf(Id),
  });
  if (data.length === 0) {
    const name = `KROMA+, ${plan.replace('plus-', '')} accounts`;
    await stripe({ method: 'POST', path: '/products', form: { id, name }, schema: Id });
  }
}

async function priced(stripe: Stripe, plan: PlanId, { prices, currency }: Shelf) {
  await shelve(stripe, plan);
  const amount = prices.get(plan) ?? 0;
  const { data } = await stripe({
    method: 'GET',
    path: '/prices',
    form: { 'lookup_keys[0]': plan, active: 'true' },
    schema: listOf(Price),
  });
  const kept = data.find((price) => price.unit_amount === amount && price.currency === currency);
  const { id } =
    kept ??
    (await stripe({
      method: 'POST',
      path: '/prices',
      form: {
        product: productOf(plan),
        currency,
        unit_amount: String(amount),
        'recurring[interval]': 'year',
        tax_behavior: 'inclusive',
        lookup_key: plan,
        transfer_lookup_key: 'true',
      },
      schema: Price,
    }));
  return [plan, { price: id, amount, currency }] as const;
}

async function openPortal(stripe: Stripe, offers: Offers, site: string) {
  const path = '/billing_portal/configurations';
  const { data } = await stripe({
    method: 'GET',
    path,
    form: { active: 'true', limit: '100' },
    schema: listOf(Marked),
  });
  const held = data.find(({ metadata }) => metadata?.shop === MARK);
  const items = Array.from(offers, ([plan, { price }]) => ({ product: productOf(plan), price }));
  const { id, login_page } = await stripe({
    method: 'POST',
    path: held ? `${path}/${held.id}` : path,
    form: { 'metadata[shop]': MARK, ...portalForm(items, site) },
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
  const plans = [...shelf.prices.keys()];
  const offers = new Map(await Promise.all(plans.map((plan) => priced(stripe, plan, shelf))));
  const { portal, orders } = await openPortal(stripe, offers, shelf.site);
  return { offers, portal, orders, secret: await listen(stripe, shelf.service) };
}

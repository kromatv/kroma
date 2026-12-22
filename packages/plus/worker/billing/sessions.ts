import { z } from 'zod';
import type { Lang } from '../mail/words';
import type { Seller } from './market';
import type { Offer } from './offers';
import { SHOP } from './shop-mark';
import type { Stripe } from './stripe';

const PURCHASE_SECS = 60 * 60;

const SELLER_FORMS: Readonly<Record<Seller, Record<string, string>>> = {
  operator: {
    billing_address_collection: 'required',
    'consent_collection[terms_of_service]': 'required',
  },
  stripe: { 'managed_payments[enabled]': 'true' },
};

const Page = z.object({ url: z.url({ protocol: /^https$/ }) });

/** Where a licence is bought: on a server, whose key is all Stripe is told of it, or on the site
 *  in the language its buyer reads. */
export type Counter = { server: string } | { lang: Lang };

/** Who buys what. */
export interface Purchase {
  counter: Counter;
  offer: Offer;
  seller: Seller;
  site: string;
  now: number;
}

const marksOf = (counter: Counter): Record<string, string> =>
  'server' in counter
    ? { 'subscription_data[metadata][server]': counter.server }
    : { 'metadata[lang]': counter.lang };

/** Opens a page of Stripe's that sells a year of `offer`, and answers its address. */
export async function purchasePage(stripe: Stripe, purchase: Purchase): Promise<string> {
  const { counter, offer, seller, site, now } = purchase;
  const { url } = await stripe({
    method: 'POST',
    path: '/checkout/sessions',
    schema: Page,
    form: {
      mode: 'subscription',
      'line_items[0][price]': offer.price,
      'line_items[0][quantity]': '1',
      'metadata[shop]': SHOP,
      'subscription_data[metadata][shop]': SHOP,
      ...marksOf(counter),
      expires_at: String(now + PURCHASE_SECS),
      success_url: `${site}/thanks?order={CHECKOUT_SESSION_ID}`,
      cancel_url: site,
      ...SELLER_FORMS[seller],
    },
  });
  return url;
}

/** Opens the page of Stripe's where a buyer changes their card or plan, cancels, and finds
 *  their invoices. */
export async function managementPage(
  stripe: Stripe,
  { customer, site, portal }: { customer: string; site: string; portal?: string },
): Promise<string> {
  const { url } = await stripe({
    method: 'POST',
    path: '/billing_portal/sessions',
    schema: Page,
    form: { customer, return_url: site, ...(portal && { configuration: portal }) },
  });
  return url;
}

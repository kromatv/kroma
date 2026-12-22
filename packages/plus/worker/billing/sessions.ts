import { z } from 'zod';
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

/** Who buys what: a server is all Stripe is told of where the licence goes, and `null` when its
 *  buyer types the key in themselves. */
export interface Purchase {
  server: string | null;
  offer: Offer;
  seller: Seller;
  site: string;
  now: number;
}

/** Opens a page of Stripe's that sells a year of `offer`, and answers its address. */
export async function purchasePage(stripe: Stripe, purchase: Purchase): Promise<string> {
  const { server, offer, seller, site, now } = purchase;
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
      ...(server && { 'subscription_data[metadata][server]': server }),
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

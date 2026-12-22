import { z } from 'zod';
import type { Offer } from './offers';
import type { Stripe } from './stripe';

const PURCHASE_SECS = 60 * 60;

/** Where anyone who paid finds their own orders, once signed in with the payment provider. */
export const ORDERS_PAGE = 'https://app.link.com';

const Page = z.object({ url: z.url({ protocol: /^https$/ }) });

/** Who buys what: a server is all Stripe is told of where the licence goes. */
export interface Purchase {
  server: string;
  offer: Offer;
  site: string;
  now: number;
}

/** Opens a page of Stripe's that sells a year of `offer` for `server`, and answers its address. */
export async function purchasePage(stripe: Stripe, purchase: Purchase): Promise<string> {
  const { server, offer, site, now } = purchase;
  const { url } = await stripe({
    method: 'POST',
    path: '/checkout/sessions',
    schema: Page,
    form: {
      mode: 'subscription',
      'line_items[0][price]': offer.price,
      'line_items[0][quantity]': '1',
      'managed_payments[enabled]': 'true',
      'subscription_data[metadata][server]': server,
      expires_at: String(now + PURCHASE_SECS),
      success_url: `${site}/thanks`,
      cancel_url: site,
    },
  });
  return url;
}

/** Opens the page of Stripe's where a buyer changes their card or plan, cancels, and finds
 *  their invoices. */
export async function managementPage(
  stripe: Stripe,
  { customer, site }: { customer: string; site: string },
): Promise<string> {
  const { url } = await stripe({
    method: 'POST',
    path: '/billing_portal/sessions',
    schema: Page,
    form: { customer, return_url: site },
  });
  return url;
}

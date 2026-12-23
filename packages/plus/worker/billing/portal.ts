import { z } from 'zod';
import { type Offer, type Offers, pricesOf } from './offers';
import type { Stripe } from './stripe';

function choice(offer: Offer, at: number): string[][] {
  const field = `features[subscription_update][products][${at}]`;
  const prices = pricesOf(offer).map((price, index) => [`${field}[prices][${index}]`, price]);
  return [[`${field}[product]`, offer.product], ...prices];
}

const choices = (offers: Offers): Record<string, string> =>
  Object.fromEntries([...offers.values()].flatMap((offer, at) => choice(offer, at)));

/** What a buyer may do on the page where they manage their subscription, as Stripe takes it. A
 *  change of plan, or from months to years, starts anew and is paid at once. */
export function portalForm(offers: Offers, site: string): Record<string, string> {
  return {
    'business_profile[terms_of_service_url]': `${site}/terms`,
    'business_profile[privacy_policy_url]': new URL('/privacy', site).href,
    default_return_url: site,
    'login_page[enabled]': 'true',
    'features[invoice_history][enabled]': 'true',
    'features[payment_method_update][enabled]': 'true',
    'features[customer_update][enabled]': 'true',
    'features[customer_update][allowed_updates][0]': 'email',
    'features[subscription_cancel][enabled]': 'true',
    'features[subscription_cancel][mode]': 'at_period_end',
    'features[subscription_update][enabled]': 'true',
    'features[subscription_update][default_allowed_updates][0]': 'price',
    'features[subscription_update][billing_cycle_anchor]': 'now',
    'features[subscription_update][proration_behavior]': 'always_invoice',
    ...choices(offers),
  };
}

/** Lets a buyer change to the plans of `offers`, and to no other. */
export async function offerChanges(stripe: Stripe, portal: string, offers: Offers): Promise<void> {
  await stripe({
    method: 'POST',
    path: `/billing_portal/configurations/${encodeURIComponent(portal)}`,
    form: choices(offers),
    schema: z.object({ id: z.string() }),
  });
}

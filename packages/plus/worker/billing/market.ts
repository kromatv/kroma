import { z } from 'zod';
import { giveBack } from './give-back';
import { end } from './refunds';
import type { Stripe } from './stripe';

/** Who sells: `operator` is whoever holds the Stripe account, `stripe` is Stripe in its own
 *  name (Managed Payments). */
export const Seller = z.enum(['operator', 'stripe']);
export type Seller = z.infer<typeof Seller>;

const Countries = z.array(z.string().regex(/^[A-Z]{2}$/));

/** Who sells, and the countries a buyer may live in. None listed, any of them. */
export interface Market {
  seller: Seller;
  countries: readonly string[];
}

/** The market the Worker's `SELLER` and `SOLD_IN` describe. */
export function marketOf({ SELLER, SOLD_IN }: { SELLER?: unknown; SOLD_IN?: unknown }): Market {
  return { seller: Seller.parse(SELLER), countries: Countries.parse(SOLD_IN) };
}

/** A purchase that went through: the subscription it opened, and the buyer's billing address. */
export const Purchased = z.object({
  subscription: z.string(),
  customer_details: z.object({
    address: z.object({ country: z.string().nullable() }).nullable(),
  }),
});
type Purchased = z.infer<typeof Purchased>;

/** Pays back and ends what somebody bought who lives where nothing is sold. */
export async function turnAway(
  { stripe, market }: { stripe: Stripe; market: Market },
  { subscription, customer_details }: Purchased,
  now: number,
): Promise<void> {
  const country = customer_details.address?.country;
  if (market.countries.length === 0 || (country && market.countries.includes(country))) {
    return;
  }
  await giveBack(stripe, { subscription, share: 'everything', now });
  await end(stripe, subscription);
}

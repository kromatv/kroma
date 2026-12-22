import { z } from 'zod';
import { Lang } from '../mail/words';
import { giveBack } from './give-back';
import { end } from './refunds';
import { SHOP } from './shop-mark';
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

/** A purchase that went through: the subscription it opened, the buyer's addresses, and the
 *  language they read when they bought it on the site. */
export const Purchased = z.object({
  id: z.string(),
  metadata: z.object({ shop: z.literal(SHOP), lang: Lang.optional().catch(undefined) }),
  subscription: z.string(),
  customer_details: z.object({
    email: z.string().nullish(),
    address: z.object({ country: z.string().nullable() }).nullable(),
  }),
});
export type Purchased = z.infer<typeof Purchased>;

/** Whether the buyer lives where KROMA+ is sold. */
export function isServed({ countries }: Market, { customer_details }: Purchased): boolean {
  const country = customer_details.address?.country;
  return countries.length === 0 || (country ? countries.includes(country) : false);
}

/** Pays back and ends what somebody bought who lives where nothing is sold, and answers whether
 *  it did. */
export async function turnAway(
  { stripe, market }: { stripe: Stripe; market: Market },
  purchased: Purchased,
  now: number,
): Promise<boolean> {
  if (isServed(market, purchased)) {
    return false;
  }
  const { subscription } = purchased;
  await giveBack(stripe, { subscription, share: 'everything', now });
  await end(stripe, subscription);
  return true;
}

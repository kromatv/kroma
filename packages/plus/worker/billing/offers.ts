import { z } from 'zod';
import { SOLD_PLANS, SoldPlanId } from '../plans';

const Currency = z.string().regex(/^[a-z]{3}$/);

const Offer = z.object({
  price: z.string().startsWith('price_'),
  amount: z.number().int().positive(),
  currencies: z.tuple([Currency], Currency),
});

/** What a year of a plan costs: Stripe's price, and what to show of it, the same amount in cents
 *  in each of its currencies. Whoever pays in another pays the first one converted. */
export type Offer = z.infer<typeof Offer>;

const Offers = z.partialRecord(SoldPlanId, Offer);

export type Offers = ReadonlyMap<SoldPlanId, Offer>;

/** The plans on sale, from the Worker's `OFFERS`. None listed, nothing on sale. */
export function offersOf(configured: unknown): Offers {
  const offers = Offers.parse(configured ?? {});
  return new Map(
    SoldPlanId.options.flatMap((plan) => {
      const offer = offers[plan];
      return offer ? [[plan, offer] as const] : [];
    }),
  );
}

/** The plans on sale as anyone may read them. */
export function priceList(offers: Offers) {
  return Array.from(offers, ([id, { amount, currencies }]) => {
    const { monthlyBytes, bps } = SOLD_PLANS[id];
    return { id, monthlyBytes, bps, yearly: { amount, currencies } };
  });
}

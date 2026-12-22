import { z } from 'zod';
import { PLANS, PlanId } from '../plans';

const Offer = z.object({
  price: z.string().startsWith('price_'),
  amount: z.number().int().positive(),
  currency: z.string().length(3),
});

/** What a year of a plan costs: Stripe's price, and the same amount in cents to show. */
export type Offer = z.infer<typeof Offer>;

const Offers = z.partialRecord(PlanId.exclude(['unlimited']), Offer);

export type Offers = ReadonlyMap<PlanId, Offer>;

/** The plans on sale, from the Worker's `OFFERS`. None listed, nothing on sale. */
export function offersOf(configured: unknown): Offers {
  const offers = Offers.parse(configured ?? {});
  return new Map(
    PlanId.options.flatMap((plan) => {
      const offer = plan === 'unlimited' ? undefined : offers[plan];
      return offer ? [[plan, offer] as const] : [];
    }),
  );
}

/** The plans on sale as anyone may read them. */
export function priceList(offers: Offers) {
  return Array.from(offers, ([id, { amount, currency }]) => {
    const { accounts, monthlyBytes, bps } = PLANS[id];
    return { id, accounts, monthlyBytes, bps, yearly: { amount, currency } };
  });
}

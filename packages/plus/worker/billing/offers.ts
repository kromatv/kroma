import { z } from 'zod';
import { SOLD_PLANS, SoldPlanId } from '../plans';

const Currency = z.string().regex(/^[a-z]{3}$/);

const Offer = z.object({
  product: z.string().nonempty(),
  price: z.string().startsWith('price_'),
  amount: z.number().int().positive(),
  currencies: z.tuple([Currency], Currency),
  isHeld: z.boolean().optional(),
});

/** What a year of a plan costs: Stripe's product and price, and what to show of it, the same amount in cents
 *  in each of its currencies. Whoever pays in another pays the first one converted. One that is
 *  held is shown, and nobody can buy it. */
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

/** The offers that are not held. */
export const unheld = (offers: Offers): Offers =>
  new Map([...offers].filter(([, { isHeld }]) => !isHeld));

/** The plans on sale as anyone may read them, those of `buyable` available. */
export function priceList(offers: Offers, buyable: Offers) {
  return Array.from(offers, ([id, { amount, currencies }]) => {
    const { monthlyBytes, bps } = SOLD_PLANS[id];
    return { id, monthlyBytes, bps, yearly: { amount, currencies }, isAvailable: buyable.has(id) };
  });
}

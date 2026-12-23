import { z } from 'zod';
import { SOLD_PLANS, SoldPlanId } from '../plans';

const Currency = z.string().regex(/^[a-z]{3}$/);

/** How often a buyer pays. */
export const Every = z.enum(['year', 'month']);
export type Every = z.infer<typeof Every>;

const PriceId = z.string().startsWith('price_');

const Price = z.object({
  price: PriceId,
  amount: z.number().int().positive(),
});

const Offer = z.object({
  product: z.string().nonempty(),
  year: Price,
  month: Price.optional(),
  currencies: z.tuple([Currency], Currency),
  past: z.array(PriceId).optional(),
  isHeld: z.boolean().optional(),
});

/** What a plan costs: Stripe's product, and its price for a year and, where it is sold that way,
 *  for a month. An amount is in cents and the same in each currency. Whoever pays in another pays
 *  the first one converted. `past` lists the prices it had before, which buyers may still be
 *  paying. A plan that is held is shown, and nobody can buy it. */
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

/** Every price an offer can be bought at, the year's first. */
export const pricesOf = ({ year, month }: Offer): string[] =>
  [year, month].flatMap((sold) => (sold ? [sold.price] : []));

/** The plan `price` pays for, now or in the past, `undefined` for one that is in no offer. */
export const planOf = (offers: Offers, price: string): SoldPlanId | undefined =>
  [...offers].find(([, offer]) => [...pricesOf(offer), ...(offer.past ?? [])].includes(price))?.[0];

/** The plans on sale as anyone may read them, those of `buyable` available. */
export function priceList(offers: Offers, buyable: Offers) {
  return Array.from(offers, ([id, { year, month, currencies }]) => ({
    id,
    ...SOLD_PLANS[id],
    yearly: { amount: year.amount, currencies },
    ...(month && { monthly: { amount: month.amount, currencies } }),
    isAvailable: buyable.has(id),
  }));
}

import { z } from 'zod';
import { SOLD_PLANS, type SoldPlanId, TERABYTE } from '../plans';
import type { Offer } from './offers';
import { listOf, type Stripe } from './stripe';

/** The currencies of a price, the first one converted for whoever pays in another. */
export type Currencies = Offer['currencies'];

const SAAS_FOR_PERSONAL_USE = 'txcd_10103000';

const Id = z.object({ id: z.string() });
const Product = Id.extend({ tax_code: z.string().nullable() });
const Price = Id.extend({
  product: z.string(),
  unit_amount: z.number().nullable(),
  currency: z.string(),
  currency_options: z.record(z.string(), z.object({ unit_amount: z.number().nullable() })),
});
type Price = z.infer<typeof Price>;

/** A plan on sale, and the product it is in Stripe. */
export interface Shelved {
  plan: SoldPlanId;
  offer: Offer;
  product: string;
}

async function shelve(stripe: Stripe, plan: SoldPlanId, id: string): Promise<void> {
  const { data } = await stripe({
    method: 'GET',
    path: '/products',
    form: { 'ids[0]': id },
    schema: listOf(Product),
  });
  const [held] = data;
  if (held?.tax_code === SAAS_FOR_PERSONAL_USE) {
    return;
  }
  const name = `KROMA+, ${SOLD_PLANS[plan].monthlyBytes / TERABYTE} TB a month`;
  await stripe({
    method: 'POST',
    path: held ? `/products/${id}` : '/products',
    form: { ...(!held && { id, name }), tax_code: SAAS_FOR_PERSONAL_USE },
    schema: Id,
  });
}

function isPriced(price: Price, amount: number, [first, ...others]: Currencies): boolean {
  const { [first]: _, ...options } = price.currency_options;
  return (
    price.currency === first &&
    price.unit_amount === amount &&
    Object.keys(options).length === others.length &&
    others.every((currency) => options[currency]?.unit_amount === amount)
  );
}

function alsoIn(currencies: readonly string[], amount: number): Record<string, string> {
  return Object.fromEntries(
    currencies.flatMap((currency) => [
      [`currency_options[${currency}][unit_amount]`, String(amount)],
      [`currency_options[${currency}][tax_behavior]`, 'inclusive'],
    ]),
  );
}

function priceForm(plan: SoldPlanId, amount: number, [currency, ...others]: Currencies) {
  return {
    currency,
    unit_amount: String(amount),
    'recurring[interval]': 'year',
    tax_behavior: 'inclusive',
    ...alsoIn(others, amount),
    lookup_key: plan,
    transfer_lookup_key: 'true',
  };
}

async function heldPrice(stripe: Stripe, plan: SoldPlanId): Promise<Price | undefined> {
  const { data } = await stripe({
    method: 'GET',
    path: '/prices',
    form: { 'lookup_keys[0]': plan, active: 'true', 'expand[0]': 'data.currency_options' },
    schema: listOf(Price),
  });
  return data[0];
}

/** Puts a plan on sale for a year at `amount` in each of `currencies`, at the price it already
 *  has when that is the same. The price is found by its lookup key, so the product it belongs to
 *  may have been made by hand. */
export async function priced(
  stripe: Stripe,
  [plan, amount]: [SoldPlanId, number],
  currencies: Currencies,
): Promise<Shelved> {
  const held = await heldPrice(stripe, plan);
  const product = held?.product ?? `kroma-${plan}`;
  await shelve(stripe, plan, product);
  const { id } =
    held && isPriced(held, amount, currencies)
      ? held
      : await stripe({
          method: 'POST',
          path: '/prices',
          form: { product, ...priceForm(plan, amount, currencies) },
          schema: Id,
        });
  return { plan, product, offer: { price: id, amount, currencies } };
}

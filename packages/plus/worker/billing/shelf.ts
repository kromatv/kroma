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
  unit_amount: z.number().nullable(),
  currency: z.string(),
  currency_options: z.record(z.string(), z.object({ unit_amount: z.number().nullable() })),
});
type Price = z.infer<typeof Price>;

/** The product a plan is, in Stripe. */
export const productOf = (plan: SoldPlanId) => `kroma-${plan}`;

async function shelve(stripe: Stripe, plan: SoldPlanId): Promise<void> {
  const id = productOf(plan);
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
    product: productOf(plan),
    currency,
    unit_amount: String(amount),
    'recurring[interval]': 'year',
    tax_behavior: 'inclusive',
    ...alsoIn(others, amount),
    lookup_key: plan,
    transfer_lookup_key: 'true',
  };
}

/** Puts a plan on sale for a year at `amount` in each of `currencies`, at the price it already
 *  has when that is the same. */
export async function priced(
  stripe: Stripe,
  [plan, amount]: [SoldPlanId, number],
  currencies: Currencies,
): Promise<[SoldPlanId, Offer]> {
  await shelve(stripe, plan);
  const { data } = await stripe({
    method: 'GET',
    path: '/prices',
    form: { 'lookup_keys[0]': plan, active: 'true', 'expand[0]': 'data.currency_options' },
    schema: listOf(Price),
  });
  const form = priceForm(plan, amount, currencies);
  const { id } =
    data.find((price) => isPriced(price, amount, currencies)) ??
    (await stripe({ method: 'POST', path: '/prices', form, schema: Id }));
  return [plan, { price: id, amount, currencies }];
}

import { z } from 'zod';
import { SOLD_PLANS, type SoldPlanId, TERABYTE } from '../plans';
import type { Every, Offer } from './offers';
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

/** What a plan costs for a year and, where it is sold that way, for a month. */
export type Amounts = Readonly<Record<'year', number> & Partial<Record<'month', number>>>;

const Whole = z.coerce
  .number()
  .int()
  .positive()
  .transform((amount) => amount * 100);
const Costs = z.union([z.tuple([Whole]), z.tuple([Whole, Whole])]);

/** Reads `29,3` as 29 a year and 3 a month, in cents, and `29` as a year alone. */
export function amountsOf(costs: string): Amounts {
  const [year, month] = Costs.parse(costs.split(','));
  return { year, ...(month !== undefined && { month }) };
}

/** A plan on sale. */
export type Shelved = readonly [SoldPlanId, Offer];

/** One price of a plan: how often it is paid, and how much. */
interface Tag {
  plan: SoldPlanId;
  every: Every;
  amount: number;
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

const lookupKey = ({ plan, every }: Pick<Tag, 'plan' | 'every'>) =>
  every === 'year' ? plan : `${plan}-monthly`;

function priceForm(tag: Tag, [currency, ...others]: Currencies) {
  const { every, amount } = tag;
  return {
    currency,
    unit_amount: String(amount),
    'recurring[interval]': every,
    tax_behavior: 'inclusive',
    ...alsoIn(others, amount),
    lookup_key: lookupKey(tag),
    transfer_lookup_key: 'true',
  };
}

async function heldPrice(stripe: Stripe, key: string): Promise<Price | undefined> {
  const { data } = await stripe({
    method: 'GET',
    path: '/prices',
    form: { 'lookup_keys[0]': key, active: 'true', 'expand[0]': 'data.currency_options' },
    schema: listOf(Price),
  });
  return data[0];
}

async function tagged(
  stripe: Stripe,
  { tag, product, currencies }: { tag: Tag; product: string; currencies: Currencies },
): Promise<Offer['year']> {
  const held = await heldPrice(stripe, lookupKey(tag));
  const { id } =
    held && isPriced(held, tag.amount, currencies)
      ? held
      : await stripe({
          method: 'POST',
          path: '/prices',
          form: { product, ...priceForm(tag, currencies) },
          schema: Id,
        });
  return { price: id, amount: tag.amount };
}

/** Puts a plan on sale at `amounts` in each of `currencies`, at the prices it already has when
 *  those are the same. A price is found by its lookup key, so the product it belongs to may have
 *  been made by hand. */
export async function priced(
  stripe: Stripe,
  [plan, { year, month }]: [SoldPlanId, Amounts],
  currencies: Currencies,
): Promise<Shelved> {
  const held = await heldPrice(stripe, lookupKey({ plan, every: 'year' }));
  const product = held?.product ?? `kroma-${plan}`;
  await shelve(stripe, plan, product);
  const at = (every: Every, amount: number) =>
    tagged(stripe, { tag: { plan, every, amount }, product, currencies });
  return [
    plan,
    {
      product,
      year: await at('year', year),
      ...(month && { month: await at('month', month) }),
      currencies,
      past: [],
    },
  ];
}

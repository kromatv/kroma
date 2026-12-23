import { z } from 'zod';
import { end } from './refunds';
import { listOf, type Stripe } from './stripe';
import { readSubscription, type Subscription } from './subscriptions';

const MONTH_SECS = (365 * 24 * 60 * 60) / 12;
const WITHDRAWAL_SECS = 14 * 24 * 60 * 60;

/** What is given back of a licence: every payment of the last fourteen days, or the last one when
 *  it is older, or else the whole months that are left of what was paid, with what a smaller plan left
 *  on the buyer's account. */
export const Share = z.enum(['everything', 'unused']);
type Share = z.infer<typeof Share>;

const Invoice = z.object({
  id: z.string(),
  created: z.number(),
  amount_paid: z.number().int(),
  ending_balance: z.number().int(),
  lines: z.object({ data: z.array(z.object({ amount: z.number().int() })) }),
});
type Invoice = z.infer<typeof Invoice>;

const Payments = listOf(z.object({ payment: z.object({ payment_intent: z.string() }) }));

const Money = z.object({ amount: z.number().int(), currency: z.string() });

/** An amount in the smallest unit of its currency. */
export type Money = z.infer<typeof Money>;

/** A licence's subscription, what to give back of it, and when. */
export interface GiveBack {
  subscription: string;
  share: Share;
  now: number;
}

interface Part {
  invoice: string;
  amount: number;
}

function latestOf(paid: readonly Invoice[], now: number): Part[] {
  return paid
    .filter(({ created }, at) => at === 0 || created > now - WITHDRAWAL_SECS)
    .map(({ id, amount_paid }) => ({ invoice: id, amount: amount_paid }));
}

function unusedOf(last: Invoice, { status, items }: Subscription, now: number): number {
  if (status === 'canceled') {
    return 0;
  }
  const [{ current_period_start: start, current_period_end: until }] = items.data;
  const months = Math.round((until - start) / MONTH_SECS);
  const left = Math.max(0, Math.floor(((until - now) * months) / (until - start)));
  const price = last.lines.data.reduce((total, { amount }) => total + Math.max(0, amount), 0);
  return Math.floor((price * left) / months) + Math.max(0, -last.ending_balance);
}

function spread(paid: readonly Invoice[], owed: number): Part[] {
  let rest = owed;
  return paid.flatMap(({ id, amount_paid }) => {
    const amount = Math.min(rest, amount_paid);
    rest -= amount;
    return amount === 0 ? [] : [{ invoice: id, amount }];
  });
}

async function refund(stripe: Stripe, { invoice, amount }: Part, share: Share): Promise<Money[]> {
  const { data } = await stripe({
    method: 'GET',
    path: '/invoice_payments',
    form: { invoice, status: 'paid', 'payment[type]': 'payment_intent' },
    schema: Payments,
  });
  const intent = data[0]?.payment.payment_intent;
  if (!intent) {
    return [];
  }
  const given = await stripe({
    method: 'POST',
    path: '/refunds',
    form: { payment_intent: intent, ...(share === 'unused' && { amount: String(amount) }) },
    once: `${share}-${intent}`,
    schema: Money,
  });
  return [given];
}

/** Pays a buyer back and ends their subscription, which ends the licence. Answers what went
 *  back, `null` when there is nothing to give. */
export async function giveBack(
  stripe: Stripe,
  { subscription: id, share, now }: GiveBack,
): Promise<Money | null> {
  const [subscription, { data: invoices }] = await Promise.all([
    readSubscription(stripe, id),
    stripe({
      method: 'GET',
      path: '/invoices',
      form: { subscription: id, status: 'paid' },
      schema: listOf(Invoice),
    }),
  ]);
  const [last] = invoices;
  if (!last) {
    return null;
  }
  const paid = invoices.filter(({ amount_paid }) => amount_paid !== 0);
  const parts =
    share === 'everything' ? latestOf(paid, now) : spread(paid, unusedOf(last, subscription, now));
  const given = (await Promise.all(parts.map((part) => refund(stripe, part, share)))).flat();
  const [first] = given;
  if (!first) {
    return null;
  }
  await end(stripe, id);
  return { ...first, amount: given.reduce((total, { amount }) => total + amount, 0) };
}

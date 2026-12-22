import { z } from 'zod';
import { end } from './refunds';
import type { Stripe } from './stripe';
import { readSubscription, type Subscription } from './subscriptions';

const MONTHS = 12;

/** What is given back of a licence's last payment: all of it, or the whole months that are left
 *  of the year it paid for. */
export const Share = z.enum(['everything', 'unused']);
type Share = z.infer<typeof Share>;

const PaidInvoices = z.object({
  data: z.array(z.object({ id: z.string(), amount_paid: z.number().int() })),
});

const Payments = z.object({
  data: z.array(z.object({ payment: z.object({ payment_intent: z.string() }) })),
});

const Money = z.object({ amount: z.number().int(), currency: z.string() });

/** An amount in the smallest unit of its currency. */
export type Money = z.infer<typeof Money>;

/** A licence's subscription, what to give back of it, and when. */
export interface GiveBack {
  subscription: string;
  share: Share;
  now: number;
}

function unusedOf(paid: number, { status, items }: Subscription, now: number): number {
  const [{ current_period_start: start, current_period_end: until }] = items.data;
  const months = Math.floor(((until - now) * MONTHS) / (until - start));
  return status === 'canceled' ? 0 : Math.floor((paid * Math.max(0, months)) / MONTHS);
}

async function paymentOf(stripe: Stripe, invoice: string): Promise<string | undefined> {
  const { data } = await stripe({
    method: 'GET',
    path: '/invoice_payments',
    form: { invoice, status: 'paid', 'payment[type]': 'payment_intent' },
    schema: Payments,
  });
  return data[0]?.payment.payment_intent;
}

async function lastPayment(stripe: Stripe, subscription: string) {
  const { data } = await stripe({
    method: 'GET',
    path: '/invoices',
    form: { subscription, status: 'paid', limit: '1' },
    schema: PaidInvoices,
  });
  const [invoice] = data;
  const intent = invoice && (await paymentOf(stripe, invoice.id));
  return invoice && intent ? { intent, paid: invoice.amount_paid } : null;
}

/** Pays a buyer back and ends their subscription, which ends the licence. Answers what went
 *  back, `null` when there is nothing to give. */
export async function giveBack(
  stripe: Stripe,
  { subscription: id, share, now }: GiveBack,
): Promise<Money | null> {
  const [subscription, payment] = await Promise.all([
    readSubscription(stripe, id),
    lastPayment(stripe, id),
  ]);
  const amount = payment && unusedOf(payment.paid, subscription, now);
  if (!payment || (share === 'unused' && !amount)) {
    return null;
  }
  const given = await stripe({
    method: 'POST',
    path: '/refunds',
    form: {
      payment_intent: payment.intent,
      ...(share === 'unused' && { amount: String(amount) }),
    },
    once: `${share}-${payment.intent}`,
    schema: Money,
  });
  await end(stripe, id);
  return given;
}

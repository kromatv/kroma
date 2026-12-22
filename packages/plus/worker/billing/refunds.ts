import { z } from 'zod';
import type { Stripe } from './stripe';

const Payments = z.object({ data: z.array(z.object({ invoice: z.string() })) });

const Invoice = z.object({
  parent: z
    .object({
      subscription_details: z.object({ subscription: z.string() }).nullable(),
    })
    .nullable(),
});

const State = z.object({ status: z.string() });

async function subscriptionOf(stripe: Stripe, invoice: string): Promise<string | null> {
  const { parent } = await stripe({
    method: 'GET',
    path: `/invoices/${encodeURIComponent(invoice)}`,
    schema: Invoice,
  });
  return parent?.subscription_details?.subscription ?? null;
}

/** Ends a subscription that still runs, at once and with nothing given back for it. */
export async function end(stripe: Stripe, subscription: string): Promise<void> {
  const path = `/subscriptions/${encodeURIComponent(subscription)}`;
  const { status } = await stripe({ method: 'GET', path, schema: State });
  if (status !== 'canceled') {
    await stripe({ method: 'DELETE', path, schema: State });
  }
}

/** Ends the subscription a payment that was given back or disputed had paid for. Stripe then
 *  announces that it ended, which is what ends the licence. */
export async function endWhatPaid(stripe: Stripe, paymentIntent: string): Promise<void> {
  const { data } = await stripe({
    method: 'GET',
    path: '/invoice_payments',
    form: { 'payment[type]': 'payment_intent', 'payment[payment_intent]': paymentIntent },
    schema: Payments,
  });
  const found = await Promise.all(data.map(({ invoice }) => subscriptionOf(stripe, invoice)));
  const subscriptions = new Set(found.filter((id) => id !== null));
  await Promise.all([...subscriptions].map((id) => end(stripe, id)));
}

import { z } from 'zod';
import type { PlanId } from '../plans';
import { PublicKey } from '../schemas';
import type { Offers } from './offers';
import type { Stripe } from './stripe';

const Item = z.object({
  price: z.object({ id: z.string() }),
  current_period_start: z.number(),
  current_period_end: z.number(),
});

const Subscription = z.object({
  id: z.string(),
  customer: z.string(),
  status: z.string(),
  cancel_at: z.number().nullable(),
  cancel_at_period_end: z.boolean(),
  ended_at: z.number().nullable(),
  cancellation_details: z.object({ reason: z.string().nullable() }).nullable(),
  metadata: z.object({ server: PublicKey.nullable().default(null) }),
  latest_invoice: z.object({ billing_reason: z.string().nullable() }).nullable(),
  items: z.object({ data: z.tuple([Item], z.unknown()) }),
});
/** A subscription as Stripe has it now, with the invoice it sent last. */
export type Subscription = z.infer<typeof Subscription>;

/** What a subscription pays for, as a licence keeps it. */
export interface Paid {
  subscription: string;
  customer: string;
  /** The server it was bought from, `null` when it was bought with none. */
  server: string | null;
  plan: PlanId;
  paidUntil: number;
  renews: boolean;
}

const UNPAID = new Set(['past_due', 'unpaid']);
const RUNNING = new Set(['active', 'trialing']);

function paidUntil(subscription: Subscription): number | null {
  const { status, ended_at, cancellation_details, items } = subscription;
  const [{ current_period_start: start, current_period_end: end }] = items.data;
  if (RUNNING.has(status)) {
    return end;
  }
  const isUnpaid = UNPAID.has(status) || cancellation_details?.reason === 'payment_failed';
  if (isUnpaid) {
    return start;
  }
  return status === 'canceled' ? Math.min(ended_at ?? end, end) : null;
}

function isRenewed(subscription: Subscription): boolean {
  const { status, cancel_at, cancel_at_period_end, latest_invoice } = subscription;
  const isFirstUnpaid =
    UNPAID.has(status) && latest_invoice?.billing_reason === 'subscription_create';
  return status !== 'canceled' && !isFirstUnpaid && !cancel_at_period_end && cancel_at === null;
}

/** Reads a subscription from Stripe as it stands now. */
export function readSubscription(stripe: Stripe, id: string): Promise<Subscription> {
  return stripe({
    method: 'GET',
    path: `/subscriptions/${encodeURIComponent(id)}`,
    form: { 'expand[]': 'latest_invoice' },
    schema: Subscription,
  });
}

/** Reads what a subscription pays for, `null` while nothing was paid for it. The events that
 *  announce one arrive in any order, so none of them is believed for its content. */
export async function readPaid(stripe: Stripe, id: string, offers: Offers): Promise<Paid | null> {
  const subscription = await readSubscription(stripe, id);
  const until = paidUntil(subscription);
  if (until === null) {
    return null;
  }
  const { customer, metadata, items } = subscription;
  const sold = [...offers].find(([, { price }]) => price === items.data[0].price.id);
  if (!sold) {
    throw new Error(`subscription ${id} is for a price that is not in OFFERS`);
  }
  return {
    subscription: id,
    customer,
    server: metadata.server,
    plan: sold[0],
    paidUntil: until,
    renews: isRenewed(subscription),
  };
}

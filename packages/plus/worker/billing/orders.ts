import { z } from 'zod';
import type { PlanId } from '../plans';
import { isServed, Purchased } from './market';
import { type Books, unusedKey, writeDown } from './paid-licences';
import { type Stripe, StripeRefusal } from './stripe';
import { readPaid } from './subscriptions';
import type { Till } from './till';

/** What Stripe calls a purchase. Only the browser that paid is given it, and it is too long to
 *  guess, so whoever shows it is the buyer. */
export const OrderId = z.string().regex(/^cs_(?:live|test)_[A-Za-z0-9]{20,200}$/);

/** What became of a purchase: nothing is paid yet, its key waits to be used, a server has its
 *  licence, or the licence ended. */
export type Order =
  | { state: 'unpaid' | 'used' | 'ended' }
  | { state: 'ready'; key: string; plan: PlanId };

/** A purchase somebody asks about, and when. */
export interface Asked {
  id: string;
  now: number;
}

const Session = z.discriminatedUnion('status', [
  z.object({ status: z.enum(['open', 'expired']) }),
  Purchased.extend({ status: z.literal('complete') }),
]);

async function readSession(stripe: Stripe, id: string) {
  try {
    return await stripe({ method: 'GET', path: `/checkout/sessions/${id}`, schema: Session });
  } catch (error) {
    if (error instanceof StripeRefusal && error.status === 404) {
      return null;
    }
    throw error;
  }
}

async function settled(till: Till, books: Books, bought: { subscription: string; now: number }) {
  const paid = await readPaid(till.stripe, bought.subscription, till.offers);
  if (!paid) {
    return { state: 'unpaid' } as const;
  }
  await writeDown(books, paid, bought.now);
  if (paid.paidUntil <= bought.now) {
    return { state: 'ended' } as const;
  }
  const key = await unusedKey(books, paid.subscription);
  return key ? ({ state: 'ready', key, plan: paid.plan } as const) : ({ state: 'used' } as const);
}

/** Answers what became of a purchase, `null` when there is none by that name. It writes the
 *  licence down itself, because a buyer can be back before Stripe has announced the payment. */
export async function readOrder(
  till: Till,
  books: Books,
  { id, now }: Asked,
): Promise<Order | null> {
  const session = await readSession(till.stripe, id);
  if (!session) {
    return null;
  }
  if (session.status !== 'complete') {
    return { state: 'unpaid' };
  }
  return isServed(till.market, session)
    ? settled(till, books, { subscription: session.subscription, now })
    : { state: 'ended' };
}

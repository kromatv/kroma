import { describe, expect, it, vi } from 'vitest';
import { DAY, NOW, party, service } from '../test-support';
import { offersOf } from './offers';
import { stripeWith } from './stripe';
import { readPaid } from './subscriptions';
import {
  type FakeSubscription,
  MONTHLY,
  PAST,
  PRICES,
  period,
  selling,
  subscription,
  YEAR,
} from './test-support';

const FAILED = { reason: 'payment_failed' };
const RENEWAL = { billing_reason: 'subscription_cycle' };

async function read(changed: Partial<FakeSubscription>) {
  const plus = await service();
  const { publicKey } = await party();
  const stripe = selling(plus);
  stripe.subscriptions.set('sub_1', subscription(publicKey, changed));
  const paid = await readPaid(stripeWith('rk_live_1'), 'sub_1', offersOf(plus.env.OFFERS));
  return { paid, server: publicKey, asked: stripe.asked };
}

describe('a subscription', () => {
  it('pays for the plan of its price, for the server it names, until its year ends', async () => {
    const { paid, server, asked } = await read({});

    expect(paid).toEqual({
      subscription: 'sub_1',
      customer: 'cus_1',
      server,
      plan: 'plus-home',
      paidUntil: NOW + YEAR,
      renews: true,
    });
    expect(asked).toEqual([
      {
        method: 'GET',
        url: 'https://api.stripe.com/v1/subscriptions/sub_1?expand%5B%5D=latest_invoice',
        form: {},
      },
    ]);
  });

  it.each([
    ['is not paid yet', { status: 'incomplete' }, undefined, undefined],
    ['was never paid', { status: 'incomplete_expired' }, undefined, undefined],
    ['is late', { status: 'past_due', latest_invoice: RENEWAL }, NOW, true],
    ['is given up on', { status: 'unpaid', latest_invoice: RENEWAL }, NOW, true],
    ['had its first payment fail later', { status: 'past_due' }, NOW, false],
    ['will stop', { cancel_at_period_end: true }, NOW + YEAR, false],
    ['will stop on a date', { cancel_at: NOW + YEAR }, NOW + YEAR, false],
    ['was stopped midway', { status: 'canceled', ended_at: NOW + DAY }, NOW + DAY, false],
    ['ended, on no date', { status: 'canceled' }, NOW + YEAR, false],
    ['ended with its year', { status: 'canceled', ended_at: NOW + YEAR + 9 }, NOW + YEAR, false],
    [
      'ended unpaid',
      { status: 'canceled', ended_at: NOW + 20 * DAY, cancellation_details: FAILED },
      NOW,
      false,
    ],
  ])('that %s pays for that long', async (_, changed, ...expected) => {
    const { paid } = await read(changed);

    expect([paid?.paidUntil, paid?.renews]).toEqual(expected);
  });

  it('that changed plan pays for the new one', async () => {
    const { paid } = await read({ items: { data: [period(PRICES['plus-family'], NOW + DAY)] } });

    expect(paid?.plan).toBe('plus-family');
    expect(paid?.paidUntil).toBe(NOW + DAY + YEAR);
  });

  it('that is paid by the month pays for the same plan, until its month ends', async () => {
    const month = { ...period(MONTHLY), current_period_end: NOW + 31 * DAY };

    const { paid } = await read({ items: { data: [month] } });

    expect(paid).toMatchObject({ plan: 'plus-home', paidUntil: NOW + 31 * DAY, renews: true });
  });

  it('at a price the plan used to have pays for the same plan', async () => {
    const { paid } = await read({ items: { data: [period(PAST)] } });

    expect(paid).toMatchObject({ plan: 'plus-family', paidUntil: NOW + YEAR, renews: true });
  });

  it('for a price nobody configured is an error, so that Stripe announces it again', async () => {
    await expect(read({ items: { data: [period('price_other')] } })).rejects.toThrow('OFFERS');
  });
});

describe('a refusal from Stripe', () => {
  it('is an error that names the call and nothing Stripe said', async () => {
    const message = 'No such customer: someone@example.com';
    vi.stubGlobal('fetch', async () => Response.json({ error: { message } }, { status: 402 }));

    const refused = readPaid(stripeWith('rk_live_1'), 'sub_1', new Map());

    await expect(refused).rejects.toThrow('stripe answered 402 to GET /subscriptions/sub_1');
  });
});

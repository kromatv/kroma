import { afterEach, describe, expect, it, vi } from 'vitest';
import { DAY, NOW, party, service } from '../test-support';
import { giveBack } from './give-back';
import { stripeWith } from './stripe';
import {
  type FakeBill,
  type FakeSubscription,
  INVOICED,
  MONTHLY,
  period,
  PRICES,
  selling,
  subscription,
  YEAR,
} from './test-support';

afterEach(() => vi.useRealTimers());

async function paid(differing: Partial<FakeSubscription> = {}) {
  const fake = selling(await service());
  const { publicKey } = await party();
  fake.subscriptions.set('sub_1', subscription(publicKey, differing));
  fake.invoices.set('pi_1', 'sub_1');
  const refunds = () => fake.asked.filter(({ url }) => url.endsWith('/refunds'));
  return { fake, refunds };
}

const refund = (share: 'everything' | 'unused', now = NOW) =>
  giveBack(stripeWith('rk_live_1'), { subscription: 'sub_1', share, now });

describe('paying a buyer back', () => {
  it('returns the whole last payment, once however often it is asked, and ends it', async () => {
    const { fake, refunds } = await paid();

    const given = await refund('everything', NOW + 3 * DAY);

    expect(given).toEqual({ amount: INVOICED, currency: 'eur' });
    expect(refunds()).toEqual([
      {
        method: 'POST',
        url: 'https://api.stripe.com/v1/refunds',
        form: { payment_intent: 'pi_1' },
        once: 'everything-pi_1',
      },
    ]);
    expect(fake.subscriptions.get('sub_1')?.status).toBe('canceled');
  });

  it.each([
    ['on the first day', NOW + 1, 11],
    ['halfway', NOW + YEAR / 2, 6],
    ['with one month and a day left', NOW + (YEAR * 11) / 12 - DAY, 1],
  ])('for what is left returns the whole months %s', async (_when, now, months) => {
    const { fake, refunds } = await paid();

    const given = await refund('unused', now);

    const amount = Math.floor((INVOICED * months) / 12);
    expect(given).toEqual({ amount, currency: 'eur' });
    expect(refunds()[0]).toMatchObject({
      form: { payment_intent: 'pi_1', amount: String(amount) },
      once: 'unused-pi_1',
    });
    expect(fake.subscriptions.get('sub_1')?.status).toBe('canceled');
  });

  it.each([
    ['in the last month', {}, NOW + (YEAR * 11) / 12 + DAY],
    ['once its year is over', {}, NOW + 2 * YEAR],
    ['of one that was stopped, so nobody is paid twice', { status: 'canceled' }, NOW + DAY],
  ])('has no month to return %s', async (_when, changed, now) => {
    const { refunds } = await paid(changed);

    const given = await refund('unused', now);

    expect(given).toBeNull();
    expect(refunds()).toEqual([]);
  });

  it('has nothing to return when nothing was paid', async () => {
    const { fake } = await paid();
    fake.invoices.clear();

    const given = await refund('everything');

    expect(given).toBeNull();
    expect(fake.subscriptions.get('sub_1')?.status).toBe('active');
  });

  it('has nothing to return of a year that was paid outside Stripe', async () => {
    const { fake, refunds } = await paid();
    const answer = fetch;
    vi.stubGlobal('fetch', async (request: Request) =>
      request.url.includes('/invoice_payments') ? Response.json({ data: [] }) : answer(request),
    );

    const given = await refund('everything');

    expect(given).toBeNull();
    expect(refunds()).toEqual([]);
    expect(fake.subscriptions.get('sub_1')?.status).toBe('active');
  });

  it('that Stripe refuses leaves the licence as it was', async () => {
    const { fake } = await paid();
    const answer = fetch;
    vi.stubGlobal('fetch', async (request: Request) =>
      request.url.endsWith('/refunds') ? Response.json({}, { status: 400 }) : answer(request),
    );

    const refused = refund('everything');

    await expect(refused).rejects.toThrow('stripe answered 400 to POST /refunds');
    expect(fake.subscriptions.get('sub_1')?.status).toBe('active');
  });
});

async function replanned(bill: Partial<FakeBill>, days: number) {
  const { fake, refunds } = await paid({
    items: { data: [period(PRICES['plus-home'], NOW + days * DAY)] },
  });
  fake.invoices.set('pi_2', 'sub_1');
  fake.bills.set('pi_2', { ...bill, created: NOW + days * DAY });
  return { fake, refunds };
}

describe('paying back a buyer who changed plan', () => {
  const UPGRADE = { amount_paid: 4450, lines: { data: [{ amount: -1450 }, { amount: 5900 }] } };
  const DOWNGRADE = {
    amount_paid: 0,
    ending_balance: -2050,
    lines: { data: [{ amount: -4950 }, { amount: 2900 }] },
  };

  it('returns both payments when they are less than fourteen days old', async () => {
    const { fake, refunds } = await replanned(UPGRADE, 5);

    const given = await refund('everything', NOW + 14 * DAY - 1);

    expect(given).toEqual({ amount: 4450 + INVOICED, currency: 'eur' });
    expect(refunds().map(({ form }) => form)).toEqual([
      { payment_intent: 'pi_2' },
      { payment_intent: 'pi_1' },
    ]);
    expect(fake.subscriptions.get('sub_1')?.status).toBe('canceled');
  });

  it('returns only the newer one once the first is fourteen days old', async () => {
    const { refunds } = await replanned(UPGRADE, 5);

    const given = await refund('everything', NOW + 14 * DAY);

    expect(given?.amount).toBe(4450);
    expect(refunds()).toHaveLength(1);
  });

  it('returns the payment that was made when the change itself cost nothing', async () => {
    const { refunds } = await replanned(DOWNGRADE, 100);

    const given = await refund('everything', NOW + 101 * DAY);

    expect(given?.amount).toBe(INVOICED);
    expect(refunds().map(({ form }) => form)).toEqual([{ payment_intent: 'pi_1' }]);
  });

  it('counts the months that are left at the price of the new plan', async () => {
    const { refunds } = await replanned(UPGRADE, 100);

    const given = await refund('unused', NOW + 100 * DAY + YEAR / 2);

    expect(given?.amount).toBe(2950);
    expect(refunds().map(({ form }) => form)).toEqual([{ payment_intent: 'pi_2', amount: '2950' }]);
  });

  it('takes from the payment before when the last one is not enough', async () => {
    const { refunds } = await replanned(UPGRADE, 100);

    const given = await refund('unused', NOW + 100 * DAY + 1);

    expect(given?.amount).toBe(Math.floor((5900 * 11) / 12));
    expect(refunds().map(({ form }) => form)).toEqual([
      { payment_intent: 'pi_2', amount: '4450' },
      { payment_intent: 'pi_1', amount: '958' },
    ]);
  });

  it('adds what a smaller plan left on their account', async () => {
    const { fake, refunds } = await replanned(DOWNGRADE, 182);
    fake.bills.set('pi_1', { amount_paid: 9900 });

    const given = await refund('unused', NOW + 182 * DAY + YEAR / 2);

    expect(given?.amount).toBe(1450 + 2050);
    expect(refunds().map(({ form }) => form)).toEqual([{ payment_intent: 'pi_1', amount: '3500' }]);
  });

  it('returns that credit in the last month too', async () => {
    const { refunds } = await replanned(DOWNGRADE, 10);

    const given = await refund('unused', NOW + 10 * DAY + YEAR - DAY);

    expect(given?.amount).toBe(2050);
    expect(refunds()).toHaveLength(1);
  });
});

async function monthly(days: number, credit = 0) {
  const month = { ...period(MONTHLY), current_period_end: NOW + days * DAY };
  const { fake, refunds } = await paid({ items: { data: [month] } });
  const bill = { amount_paid: 300, ending_balance: -credit, lines: { data: [{ amount: 300 }] } };
  fake.bills.set('pi_1', bill);
  return { refunds };
}

describe('paying back a buyer who pays by the month', () => {
  it.each([28, 31])('has no whole month left of one of %d days', async (days) => {
    const { refunds } = await monthly(days);

    const given = await refund('unused', NOW + DAY);

    expect(given).toBeNull();
    expect(refunds()).toEqual([]);
  });

  it('returns what they left on their account', async () => {
    await monthly(30, 200);

    const given = await refund('unused', NOW + DAY);

    expect(given?.amount).toBe(200);
  });
});

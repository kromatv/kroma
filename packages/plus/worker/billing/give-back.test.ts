import { afterEach, describe, expect, it, vi } from 'vitest';
import { DAY, NOW, party, service } from '../test-support';
import { giveBack } from './give-back';
import { stripeWith } from './stripe';
import { type FakeSubscription, INVOICED, selling, subscription, YEAR } from './test-support';

afterEach(() => vi.useRealTimers());

async function paid(changed: Partial<FakeSubscription> = {}) {
  const fake = selling(await service());
  const { publicKey } = await party();
  fake.subscriptions.set('sub_1', subscription(publicKey, changed));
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

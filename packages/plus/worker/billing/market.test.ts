import { describe, expect, it } from 'vitest';
import { party, service } from '../test-support';
import { headerOf, selling, subscription } from './test-support';

async function buyFrom(country: string | null, soldIn = ['CH'], invoices = [['pi_1', 'sub_1']]) {
  const plus = await service();
  const stripe = selling(plus);
  plus.env.SOLD_IN = soldIn;
  const { publicKey } = await party();
  stripe.subscriptions.set('sub_1', subscription(publicKey));
  for (const [payment = '', subscribed = ''] of invoices) {
    stripe.invoices.set(payment, subscribed);
  }
  const object = { subscription: 'sub_1', customer_details: { address: country && { country } } };
  const body = JSON.stringify({ type: 'checkout.session.completed', data: { object } });
  const headers = { 'stripe-signature': await headerOf(body) };
  const heard = await plus.app.request('/v1/stripe', { method: 'POST', headers, body }, plus.env);
  const refunds = stripe.asked.filter(({ url }) => url.endsWith('/refunds'));
  return { heard, refunds, stripe, status: stripe.subscriptions.get('sub_1')?.status };
}

describe('a purchase', () => {
  it('from a country it is sold in stands', async () => {
    const { heard, stripe, status } = await buyFrom('CH');

    expect(heard.status).toBe(200);
    expect(stripe.asked).toEqual([]);
    expect(status).toBe('active');
  });

  it.each(['FR', null])(
    'from %s, where it is not, is paid back in full and ended',
    async (from) => {
      const { heard, refunds, status } = await buyFrom(from);

      expect(heard.status).toBe(200);
      expect(refunds).toEqual([
        expect.objectContaining({ form: { payment_intent: 'pi_1' }, once: 'everything-pi_1' }),
      ]);
      expect(status).toBe('canceled');
    },
  );

  it('from there that is not paid yet is only ended', async () => {
    const { refunds, status } = await buyFrom('FR', ['CH'], []);

    expect(refunds).toEqual([]);
    expect(status).toBe('canceled');
  });

  it('stands from anywhere while no country is named', async () => {
    const { stripe, status } = await buyFrom('FR', []);

    expect(stripe.asked).toEqual([]);
    expect(status).toBe('active');
  });
});

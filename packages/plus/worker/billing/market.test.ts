import { describe, expect, it } from 'vitest';
import { party, service } from '../test-support';
import { headerOf, selling, subscription } from './test-support';

const PURCHASE = {
  soldIn: ['CH'],
  invoices: [['pi_1', 'sub_1'] as const],
  shop: 'kroma-plus',
  lang: 'fr',
};
const BUYER = 'jo@home.test';

async function buyFrom(country: string | null, changed: Partial<typeof PURCHASE> = {}) {
  const { soldIn, invoices, shop, lang } = { ...PURCHASE, ...changed };
  const plus = await service();
  const stripe = selling(plus);
  plus.env.SOLD_IN = soldIn;
  const { publicKey } = await party();
  stripe.subscriptions.set('sub_1', subscription(publicKey));
  invoices.forEach(([payment, subscribed]) => stripe.invoices.set(payment, subscribed));
  const address = country && { country };
  const object = {
    id: 'cs_live_1',
    metadata: { shop, ...(lang && { lang }) },
    subscription: 'sub_1',
    customer_details: { address, email: BUYER },
  };
  const body = JSON.stringify({ type: 'checkout.session.completed', data: { object } });
  const headers = { 'stripe-signature': await headerOf(body) };
  const heard = await plus.app.request('/v1/stripe', { method: 'POST', headers, body }, plus.env);
  const refunds = stripe.asked.filter(({ url }) => url.endsWith('/refunds'));
  return { plus, heard, refunds, stripe, status: stripe.subscriptions.get('sub_1')?.status };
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
    const { refunds, status } = await buyFrom('FR', { invoices: [] });

    expect(refunds).toEqual([]);
    expect(status).toBe('canceled');
  });

  it('of something else the same account sells is left alone', async () => {
    const { heard, stripe, status } = await buyFrom('FR', { shop: 'another' });

    expect(heard.status).toBe(200);
    expect(stripe.asked).toEqual([]);
    expect(status).toBe('active');
  });

  it('stands from anywhere while no country is named', async () => {
    const { stripe, status } = await buyFrom('FR', { soldIn: [] });

    expect(stripe.asked).toEqual([]);
    expect(status).toBe('active');
  });
});

describe('the letter to a buyer', () => {
  it('leads back to a licence bought on the site, in the language it was bought in', async () => {
    const { plus } = await buyFrom('CH');

    expect(plus.letters).toEqual([
      expect.objectContaining({
        to: BUYER,
        from: { email: 'no-reply@kroma.tv', name: 'KROMA+' },
        replyTo: 'support@kroma.tv',
        subject: 'Votre licence KROMA+',
        text: expect.stringContaining('https://kroma.tv/plus/thanks?order=cs_live_1'),
      }),
    ]);
  });

  it.each([
    ['from a server, which has the licence already', 'CH', { lang: '' }],
    ['in a language nobody writes', 'CH', { lang: 'xx' }],
    ['where nothing is sold', 'FR', {}],
  ])('is not sent for a purchase made %s', async (_made, country, changed) => {
    const { plus, heard } = await buyFrom(country, changed);

    expect(heard.status).toBe(200);
    expect(plus.letters).toEqual([]);
  });
});

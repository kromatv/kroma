import { describe, expect, it, vi } from 'vitest';
import worker from '../index';
import { service } from '../test-support';
import { selling } from './test-support';

const held = { currencies: ['usd'], isHeld: true };

async function shop() {
  const plus = await service();
  const stripe = selling(plus);
  plus.env.PORTAL = 'bpc_1';
  const changes = () => stripe.asked.filter(({ url }) => url.includes('/configurations/'));
  return { plus, changes };
}

describe('the plans a buyer may change to', () => {
  it('are every night the ones on sale, by the year and by the month, without those that are held', async () => {
    const { plus, changes } = await shop();
    const largest = { product: 'prod_3', year: { price: 'price_3', amount: 9900 }, ...held };
    Object.assign(plus.env.OFFERS ?? {}, { 'plus-circle': largest });

    await worker.scheduled({}, plus.env);

    const products = 'features[subscription_update][products]';
    expect(changes()).toEqual([
      {
        method: 'POST',
        url: 'https://api.stripe.com/v1/billing_portal/configurations/bpc_1',
        form: {
          [`${products}[0][product]`]: 'prod_1',
          [`${products}[0][prices][0]`]: 'price_ten',
          [`${products}[0][prices][1]`]: 'price_ten_a_month',
          [`${products}[1][product]`]: 'prod_2',
          [`${products}[1][prices][0]`]: 'price_many',
        },
      },
    ]);
  });

  it.each([
    ['nothing is on sale', { OFFERS: {} }],
    ['the account keeps its own page', { PORTAL: '' }],
  ])('are left alone while %s', async (_when, settings) => {
    const { plus, changes } = await shop();
    Object.assign(plus.env, settings);

    await worker.scheduled({}, plus.env);

    expect(changes()).toEqual([]);
  });

  it('do not stop the rest of the night when Stripe refuses them', async () => {
    const { plus } = await shop();
    const told = vi.spyOn(console, 'error').mockReturnValue();
    plus.env.PORTAL = 'bpc_unknown';

    await worker.scheduled({}, plus.env);

    expect(told).toHaveBeenCalledOnce();
  });
});

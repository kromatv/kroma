import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Asked, askedOf } from './test-support';
import { openShop, type Shelf } from './shop';
import { stripeWith } from './stripe';

const SHELF: Shelf = {
  prices: new Map([
    ['plus-home', { year: 2900, month: 300 }],
    ['plus-family', { year: 5900 }],
  ]),
  currencies: ['usd', 'eur', 'chf'],
  service: 'https://plus.kroma.tv',
  site: 'https://kroma.tv/plus',
};
const PORTALS = '/v1/billing_portal/configurations';

type Made = Record<string, unknown> & { id: string };

function lists(made: Map<string, Made[]>, { url }: Asked): Made[] {
  const { pathname, searchParams } = new URL(url);
  const key = searchParams.get('lookup_keys[0]');
  const id = searchParams.get('ids[0]');
  return (made.get(pathname) ?? []).filter(
    (one) => (!key || one.lookup_key === key) && (!id || one.id === id),
  );
}

function optionsOf(form: Record<string, string>) {
  const options = Object.entries(form).flatMap(([field, value]) => {
    const [, currency] = /^currency_options\[(\w+)\]\[unit_amount\]$/.exec(field) ?? [];
    return currency ? [[currency, { unit_amount: Number(value) }] as const] : [];
  });
  return Object.fromEntries([
    ...options,
    [form.currency ?? '', { unit_amount: Number(form.unit_amount) }],
  ]);
}

function makes(made: Map<string, Made[]>, { url, form }: Asked): Made {
  const { pathname } = new URL(url);
  const held = [...made.values()].flat().find(({ id }) => pathname.endsWith(`/${id}`));
  if (held) {
    return Object.assign(held, form);
  }
  const kept = made.get(pathname) ?? [];
  const one = {
    ...form,
    id: form.id ?? `${pathname.split('/').at(-1)}_${kept.length + 1}`,
    unit_amount: Number(form.unit_amount),
    currency_options: optionsOf(form),
    metadata: { shop: form['metadata[shop]'] ?? '' },
    login_page: { url: 'https://billing.stripe.com/p/login/1' },
  };
  made.set(pathname, [
    ...kept.filter(({ lookup_key }) => !lookup_key || lookup_key !== form.lookup_key),
    one,
  ]);
  return pathname.endsWith('webhook_endpoints') ? { ...one, secret: 'whsec_1' } : one;
}

function account() {
  const made = new Map<string, Made[]>();
  const asked: Asked[] = [];
  vi.stubGlobal('fetch', async (request: Request) => {
    const call = await askedOf(request);
    asked.push(call);
    return Response.json(call.method === 'GET' ? { data: lists(made, call) } : makes(made, call));
  });
  const written = () =>
    asked.filter(({ method }) => method === 'POST').map(({ url }) => new URL(url).pathname);
  return { made, asked, written, stripe: stripeWith('rk_live_1') };
}

afterEach(() => vi.unstubAllGlobals());

describe('a shop opened in an empty account', () => {
  it('answers what the Worker is configured with', async () => {
    const { stripe } = account();

    const shop = await openShop(stripe, SHELF);

    expect(Object.fromEntries(shop.offers)).toEqual({
      'plus-home': {
        product: 'kroma-plus-home',
        year: { price: expect.stringMatching(/^prices_/), amount: 2900 },
        month: { price: expect.stringMatching(/^prices_/), amount: 300 },
        currencies: SHELF.currencies,
        past: [],
      },
      'plus-family': {
        product: 'kroma-plus-family',
        year: { price: expect.stringMatching(/^prices_/), amount: 5900 },
        currencies: SHELF.currencies,
        past: [],
      },
    });
    expect(shop).toMatchObject({
      portal: 'configurations_1',
      orders: 'https://billing.stripe.com/p/login/1',
      secret: 'whsec_1',
    });
  });

  it('sells each plan by the year, tax included', async () => {
    const { stripe, made } = account();

    await openShop(stripe, SHELF);

    expect(made.get('/v1/products')).toEqual([
      expect.objectContaining({
        id: 'kroma-plus-home',
        name: 'KROMA+, 1 TB a month',
        tax_code: 'txcd_10103000',
      }),
      expect.objectContaining({ id: 'kroma-plus-family', name: 'KROMA+, 2.5 TB a month' }),
    ]);
    expect(made.get('/v1/prices')).toContainEqual(
      expect.objectContaining({
        product: 'kroma-plus-home',
        unit_amount: 2900,
        currency: 'usd',
        'currency_options[eur][unit_amount]': '2900',
        'currency_options[eur][tax_behavior]': 'inclusive',
        'currency_options[chf][unit_amount]': '2900',
        'recurring[interval]': 'year',
        tax_behavior: 'inclusive',
      }),
    );
  });

  it('sells it by the month as well, on the same product, where that has a price', async () => {
    const { stripe, made } = account();

    const { offers } = await openShop(stripe, SHELF);

    const months = made
      .get('/v1/prices')
      ?.filter((price) => price['recurring[interval]'] === 'month');
    expect(months).toEqual([
      expect.objectContaining({
        product: 'kroma-plus-home',
        lookup_key: 'plus-home-monthly',
        unit_amount: 300,
        'currency_options[chf][unit_amount]': '300',
        tax_behavior: 'inclusive',
      }),
    ]);
    expect(made.get(PORTALS)?.[0]).toMatchObject({
      'features[subscription_update][products][0][prices][0]': offers.get('plus-home')?.year.price,
      'features[subscription_update][products][0][prices][1]':
        offers.get('plus-home')?.month?.price,
    });
  });

  it('makes a change of plan start a new year that is paid at once', async () => {
    const { stripe, made } = account();

    const { offers } = await openShop(stripe, SHELF);

    expect(made.get(PORTALS)?.[0]).toMatchObject({
      'features[subscription_update][billing_cycle_anchor]': 'now',
      'features[subscription_update][proration_behavior]': 'always_invoice',
      'features[subscription_update][products][1][product]': 'kroma-plus-family',
      'features[subscription_update][products][1][prices][0]':
        offers.get('plus-family')?.year.price,
      'features[subscription_cancel][mode]': 'at_period_end',
      'business_profile[privacy_policy_url]': 'https://kroma.tv/privacy',
    });
  });

  it('makes the endpoint last, whose secret is shown once', async () => {
    const { stripe, written } = account();

    await openShop(stripe, SHELF);

    expect(written().at(-1)).toBe('/v1/webhook_endpoints');
  });

  it('hears of every payment, refund and dispute', async () => {
    const { stripe, made } = account();

    await openShop(stripe, SHELF);

    const [endpoint] = made.get('/v1/webhook_endpoints') ?? [];
    expect(endpoint).toMatchObject({
      url: 'https://plus.kroma.tv/v1/stripe',
      api_version: '2026-09-30.endive',
      'enabled_events[0]': 'customer.subscription.created',
      'enabled_events[5]': 'charge.dispute.created',
    });
  });
});

describe('a shop opened again', () => {
  it('adds nothing, and has no secret to show', async () => {
    const { stripe, made, asked, written } = account();
    const first = await openShop(stripe, SHELF);
    asked.length = 0;

    const again = await openShop(stripe, SHELF);

    expect(again).toEqual({ ...first, secret: null });
    expect(written()).toEqual([
      `${PORTALS}/configurations_1`,
      '/v1/webhook_endpoints/webhook_endpoints_1',
    ]);
    expect(made.get(PORTALS)).toHaveLength(1);
  });

  it.each<[string, Partial<Shelf>]>([
    ['another amount', { prices: new Map([['plus-home', { year: 3900 }]]) }],
    ['another currency', { currencies: ['usd', 'eur', 'gbp'] }],
    ['another first currency', { currencies: ['eur', 'usd', 'chf'] }],
    ['fewer currencies', { currencies: ['usd', 'eur'] }],
  ])('sells at a new price for %s', async (_, changed) => {
    const { stripe } = account();
    const first = await openShop(stripe, SHELF);

    const again = await openShop(stripe, { ...SHELF, ...changed });

    expect(again.offers.get('plus-home')?.year.price).not.toBe(
      first.offers.get('plus-home')?.year.price,
    );
  });

  it('puts right a product with another tax code, and leaves its name', async () => {
    const { stripe, made } = account();
    const renamed = { id: 'kroma-plus-home', name: 'KROMA+ at home', tax_code: null };
    made.set('/v1/products', [renamed]);

    await openShop(stripe, { ...SHELF, prices: new Map([['plus-home', { year: 2900 }]]) });

    expect(made.get('/v1/products')).toEqual([{ ...renamed, tax_code: 'txcd_10103000' }]);
  });

  it.each([
    ['keeps', 2900, 'price_by_hand'],
    ['replaces', 3900, 'prices_2'],
  ])('%s the price of a plan made by hand, on its own product', async (_, amount, price) => {
    const { stripe, made } = account();
    const product = 'prod_by_hand';
    made.set('/v1/products', [{ id: product, tax_code: 'txcd_10103000' }]);
    made.set('/v1/prices', [
      {
        id: 'price_by_hand',
        product,
        lookup_key: 'plus-home',
        unit_amount: 2900,
        currency: 'usd',
        currency_options: Object.fromEntries(
          SHELF.currencies.map((currency) => [currency, { unit_amount: 2900 }]),
        ),
      },
    ]);

    const { offers } = await openShop(stripe, {
      ...SHELF,
      prices: new Map([['plus-home', { year: amount }]]),
    });

    expect(offers.get('plus-home')?.year.price).toBe(price);
    expect(made.get('/v1/products')).toHaveLength(1);
    expect(made.get('/v1/prices')).toEqual([expect.objectContaining({ id: price, product })]);
    expect(made.get(PORTALS)?.[0]).toMatchObject({
      'features[subscription_update][products][0][product]': product,
      'features[subscription_update][products][0][prices][0]': price,
    });
  });

  it('leaves the portal of another product alone', async () => {
    const { stripe, made } = account();
    made.set(PORTALS, [{ id: 'bpc_other', metadata: null }]);

    const { portal } = await openShop(stripe, SHELF);

    expect(portal).toBe('configurations_2');
  });
});

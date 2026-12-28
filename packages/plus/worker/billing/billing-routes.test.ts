import { describe, expect, it, vi } from 'vitest';
import { GRACE_SECS } from '../standing';
import {
  addRelay,
  DAY,
  haveRoom,
  NOW,
  type Party,
  party,
  type Service,
  service,
} from '../test-support';
import {
  type FakeSubscription,
  headerOf,
  PRICES,
  period,
  selling,
  subscription,
  YEAR,
} from './test-support';

async function shop() {
  const plus = await service();
  const stripe = selling(plus);
  const server = await party();
  const announce = async (type: string, object: unknown, header?: string) => {
    const body = JSON.stringify({ id: 'evt_1', type, data: { object } });
    const now = Math.floor(Date.now() / 1000);
    const headers = { 'stripe-signature': header ?? (await headerOf(body, now)) };
    return plus.app.request('/v1/stripe', { method: 'POST', headers, body }, plus.env);
  };
  const change = async (changed: Partial<FakeSubscription> = {}) => {
    const bought = subscription(server.publicKey, changed);
    stripe.subscriptions.set(bought.id, bought);
    return announce('customer.subscription.updated', bought);
  };
  return { plus, stripe, server, announce, change };
}

const at = (secs: number) => vi.setSystemTime(secs * 1000);

async function licenceOf(plus: Service, server: Party) {
  const response = await plus.ask(server, { act: 'pass' });
  const { relay, licence } = await response.json();
  return { hasPass: relay !== null, licence };
}

async function offered(plus: Service): Promise<string[]> {
  const response = await plus.app.request('/v1/plans', {}, plus.env);
  const { plans } = await response.json();
  return plans
    .filter(({ isAvailable }: { isAvailable: boolean }) => isAvailable)
    .map(({ id }: { id: string }) => id);
}

describe('the price list', () => {
  it('is what is on sale, for any page to read and to keep for a minute', async () => {
    const { plus } = await shop();

    const response = await plus.app.request('/v1/plans', {}, plus.env);

    expect(response.headers.get('cache-control')).toBe('public, max-age=60');
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(await response.json()).toEqual({
      plans: [
        {
          id: 'plus-home',
          monthlyBytes: 1024 ** 4,
          bps: 100_000_000,
          yearly: { amount: 2900, currencies: ['usd', 'eur'] },
          monthly: { amount: 300, currencies: ['usd', 'eur'] },
          isAvailable: true,
        },
        {
          id: 'plus-family',
          monthlyBytes: 2.5 * 1024 ** 4,
          bps: 200_000_000,
          yearly: { amount: 5900, currencies: ['usd', 'eur'] },
          isAvailable: true,
        },
      ],
      soldIn: ['CH'],
    });
  });

  it('is empty with a test key, whose cards anyone can type, except on this machine', async () => {
    const plus = await service();
    selling(plus);
    plus.env.STRIPE_KEY = 'rk_test_1';

    const live = await plus.app.request('/v1/plans', {}, plus.env);
    plus.env.PUBLIC_URL = 'http://localhost:8787';
    const local = await plus.app.request('/v1/plans', {}, plus.env);

    expect(await live.json()).toEqual({ plans: [], soldIn: [] });
    expect((await local.json()).plans).toHaveLength(2);
  });

  it.each([
    ['a key', 'STRIPE_KEY'],
    ['prices', 'OFFERS'],
  ] as const)('is empty until there are %s to sell with', async (_what, setting) => {
    const plus = await service();
    selling(plus);
    plus.env[setting] = undefined;

    const response = await plus.app.request('/v1/plans', {}, plus.env);

    expect(await response.json()).toEqual({ plans: [], soldIn: [] });
  });
});

describe('the room there is', () => {
  it('offers a plan while its traffic fits beside that of the licences that run', async () => {
    const { plus } = await shop();
    await haveRoom(plus.db, 4.5);

    const empty = await offered(plus);
    await plus.grant('plus-home', NOW + DAY);
    await plus.grant('plus-home');
    const tight = await offered(plus);
    await plus.grant('plus-home', NOW + DAY);
    const tighter = await offered(plus);
    await plus.grant('plus-home', NOW + DAY);
    const full = await offered(plus);

    expect(empty).toEqual(['plus-home', 'plus-family']);
    expect(tight).toEqual(['plus-home', 'plus-family']);
    expect(tighter).toEqual(['plus-home']);
    expect(full).toEqual([]);
  });

  it('is that of the relays that are there', async () => {
    const { plus } = await shop();
    await addRelay(plus.db, { name: 'eu1', key: 'key', ip: '192.0.2.9' });
    await haveRoom(plus.db, 1.5);

    const both = await offered(plus);
    await plus.db.prepare("UPDATE relays SET heard_at = 0 WHERE name = 'eu1'").run();
    const one = await offered(plus);
    await plus.db.prepare('DELETE FROM relays').run();
    const none = await offered(plus);

    expect(both).toEqual(['plus-home', 'plus-family']);
    expect(one).toEqual(['plus-home']);
    expect(none).toEqual([]);
  });

  it('leaves a plan that no longer fits on the list, marked as not available', async () => {
    const { plus } = await shop();
    await haveRoom(plus.db, 1);

    const response = await plus.app.request('/v1/plans', {}, plus.env);

    const { plans } = await response.json();
    expect(plans).toMatchObject([
      { id: 'plus-home', isAvailable: true },
      { id: 'plus-family', isAvailable: false },
    ]);
  });

  it('leaves a plan that is held on the list, and sells it to nobody', async () => {
    const { plus } = await shop();
    plus.env.OFFERS = {
      'plus-home': {
        product: 'prod_1',
        year: { price: 'price_1', amount: 2900 },
        currencies: ['usd'],
      },
      'plus-circle': {
        product: 'prod_2',
        year: { price: 'price_2', amount: 9900 },
        currencies: ['usd'],
        isHeld: true,
      },
    };

    const response = await plus.app.request('/v1/plans', {}, plus.env);
    const order = await plus.post('/v1/orders', { plan: 'plus-circle' });

    const { plans } = await response.json();
    expect(plans).toMatchObject([
      { id: 'plus-home', isAvailable: true },
      { id: 'plus-circle', isAvailable: false },
    ]);
    expect(order.status).toBe(409);
  });

  it('is not taken by a licence that ended, nor by one with no limit', async () => {
    const { plus } = await shop();
    await haveRoom(plus.db, 1);
    await plus.grant('plus-home', NOW);
    await plus.grant('unlimited');

    expect(await offered(plus)).toEqual(['plus-home']);
  });

  it('is kept for a licence that renews until its days of grace are over', async () => {
    const { plus, change } = await shop();
    await haveRoom(plus.db, 1);
    await change();

    at(NOW + YEAR + GRACE_SECS - 1);
    const late = await offered(plus);
    at(NOW + YEAR + GRACE_SECS);
    const over = await offered(plus);

    expect(late).toEqual([]);
    expect(over).toEqual(['plus-home']);
  });

  it('does not keep a paid year from being written down', async () => {
    const { plus, server, change } = await shop();
    await haveRoom(plus.db, 0);

    const heard = await change();

    expect(heard.status).toBe(200);
    expect(await licenceOf(plus, server)).toMatchObject({ hasPass: true });
  });
});

describe('a year that is paid', () => {
  it('lets the server it was bought from in, with no key to type', async () => {
    const { plus, server, change } = await shop();

    const before = await licenceOf(plus, server);
    const heard = await change();
    const after = await licenceOf(plus, server);

    expect(before).toEqual({ hasPass: false, licence: null });
    expect(heard.status).toBe(200);
    expect(after.hasPass).toBe(true);
    expect(after.licence).toMatchObject({
      plan: 'plus-home',
      paidUntil: NOW + YEAR,
      renews: true,
      isManaged: true,
    });
  });

  it('is one licence however often it is announced, and longer once renewed', async () => {
    const { plus, server, change } = await shop();
    await change();
    await change();

    await change({ items: { data: [period(PRICES['plus-family'], NOW + YEAR)] } });

    const { results } = await plus.db.prepare('SELECT id FROM licences').all();
    const { licence } = await licenceOf(plus, server);
    expect(results).toHaveLength(1);
    expect(licence).toMatchObject({ plan: 'plus-family', paidUntil: NOW + 2 * YEAR });
  });

  it('stays with the server its key took it to', async () => {
    const { plus, server, change } = await shop();
    const next = await party();
    await change();
    const { key } = await (await plus.ask(server, { act: 'key' })).json();
    await plus.ask(next, { act: 'activate', key });

    await change({ cancel_at_period_end: true });

    expect((await licenceOf(plus, server)).licence).toBeNull();
    expect((await licenceOf(plus, next)).licence).toMatchObject({ renews: false });
  });

  it('takes the place of one that ended', async () => {
    const { plus, server, change } = await shop();
    await change();
    at(NOW + YEAR + GRACE_SECS - 1);
    const late = await licenceOf(plus, server);
    at(NOW + YEAR + GRACE_SECS);
    const ended = await licenceOf(plus, server);

    await change({
      id: 'sub_2',
      items: { data: [period(PRICES['plus-family'], NOW + YEAR + DAY)] },
    });

    const again = await licenceOf(plus, server);
    expect(late.hasPass).toBe(true);
    expect(ended).toMatchObject({ hasPass: false, licence: { standing: { state: 'ended' } } });
    expect(again).toMatchObject({ hasPass: true, licence: { plan: 'plus-family' } });
  });

  it('leaves alone a licence that still runs', async () => {
    const { plus, server, change } = await shop();
    await change();

    await change({ id: 'sub_2', items: { data: [period(PRICES['plus-family'])] } });

    const { results } = await plus.db.prepare('SELECT id FROM licences').all();
    expect(results).toHaveLength(2);
    expect((await licenceOf(plus, server)).licence.plan).toBe('plus-home');
  });
});

describe('a payment that is given back', () => {
  it.each([
    ['charge.refunded', { refunded: true }],
    ['charge.dispute.created', {}],
  ])('by %s ends the subscription, and with it the licence', async (type, extra) => {
    const { plus, stripe, server, announce, change } = await shop();
    await change();
    stripe.invoices.set('pi_1', 'sub_1');
    at(NOW + 5 * DAY);

    const heard = await announce(type, { payment_intent: 'pi_1', ...extra });
    await announce('customer.subscription.deleted', stripe.subscriptions.get('sub_1'));

    expect(heard.status).toBe(200);
    expect(stripe.subscriptions.get('sub_1')?.status).toBe('canceled');
    expect(await licenceOf(plus, server)).toMatchObject({
      hasPass: false,
      licence: { paidUntil: NOW + 5 * DAY, renews: false, standing: { state: 'ended' } },
    });
  });

  it('leaves its server free to buy again at once', async () => {
    const { plus, stripe, server, announce, change } = await shop();
    await change();
    stripe.invoices.set('pi_1', 'sub_1');
    at(NOW + 5 * DAY);
    await announce('charge.refunded', { payment_intent: 'pi_1', refunded: true });
    await announce('customer.subscription.deleted', stripe.subscriptions.get('sub_1'));

    await change({ id: 'sub_2', items: { data: [period(PRICES['plus-family'], NOW + 5 * DAY)] } });

    expect(await licenceOf(plus, server)).toMatchObject({
      hasPass: true,
      licence: { plan: 'plus-family' },
    });
  });

  it('in part changes nothing', async () => {
    const { stripe, announce, change } = await shop();
    await change();
    stripe.invoices.set('pi_1', 'sub_1');

    const heard = await announce('charge.refunded', { payment_intent: 'pi_1', refunded: false });

    expect(heard.status).toBe(200);
    expect(stripe.subscriptions.get('sub_1')?.status).toBe('active');
  });

  it('twice ends its subscription once', async () => {
    const { stripe, announce, change } = await shop();
    await change();
    stripe.invoices.set('pi_1', 'sub_1');
    const refund = { payment_intent: 'pi_1', refunded: true };

    await announce('charge.refunded', refund);
    const again = await announce('charge.refunded', refund);

    expect(again.status).toBe(200);
    expect(stripe.asked.filter(({ method }) => method === 'DELETE')).toHaveLength(1);
  });

  it.each([
    ['without an invoice', 'pi_9', ['GET']],
    ['on an invoice of no subscription', 'pi_1', ['GET', 'GET']],
  ])('for something else than a licence, %s, is left alone', async (_, payment, asked) => {
    const { stripe, announce } = await shop();
    stripe.invoices.set('pi_1', '');

    const heard = await announce('charge.refunded', { payment_intent: payment, refunded: true });

    expect(heard.status).toBe(200);
    expect(stripe.asked.map(({ method }) => method)).toEqual(asked);
  });
});

describe('an announcement', () => {
  it('nobody signed is refused, whatever it says', async () => {
    const { plus, stripe, server, announce } = await shop();
    const bought = subscription(server.publicKey);
    stripe.subscriptions.set('sub_1', bought);

    const heard = await announce('customer.subscription.created', bought, `t=${NOW},v1=00`);
    const bare = await plus.app.request('/v1/stripe', { method: 'POST', body: '{}' }, plus.env);

    expect([heard.status, bare.status]).toEqual([401, 401]);
    expect(stripe.asked).toEqual([]);
    expect((await licenceOf(plus, server)).licence).toBeNull();
  });

  it('of a subscription nobody paid yet gives no licence', async () => {
    const { plus, server, change } = await shop();

    const heard = await change({ status: 'incomplete' });

    expect(heard.status).toBe(200);
    expect((await licenceOf(plus, server)).licence).toBeNull();
  });

  it('of something this service does not follow is heard and left', async () => {
    const { stripe, announce } = await shop();

    const statuses = await Promise.all([
      announce('customer.created', { id: 'cus_1' }),
      announce('customer.subscription.created', { id: 'sub_9', metadata: {} }),
    ]);

    expect(statuses.map(({ status }) => status)).toEqual([200, 200]);
    expect(stripe.asked).toEqual([]);
  });

  it('that cannot be followed yet is asked for again', async () => {
    const { server, announce } = await shop();
    vi.spyOn(console, 'error').mockReturnValue();

    const heard = await announce('customer.subscription.created', subscription(server.publicKey));

    expect(heard.status).toBe(500);
  });

  it('too long to be one is not read', async () => {
    const { announce } = await shop();

    const heard = await announce('customer.created', { id: 'x'.repeat(256 * 1024) });

    expect(heard.status).toBe(413);
  });

  it('finds nobody while nothing is on sale', async () => {
    const { plus, announce } = await shop();
    plus.env.STRIPE_WEBHOOK_SECRET = undefined;

    const heard = await announce('customer.created', { id: 'cus_1' });

    expect(heard.status).toBe(503);
  });
});

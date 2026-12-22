import { afterEach, describe, expect, it, vi } from 'vitest';
import { GRACE_SECS } from '../standing';
import { DAY, NOW, type Party, party, type Service, service } from '../test-support';
import {
  type FakeSubscription,
  headerOf,
  PRICES,
  period,
  selling,
  subscription,
  YEAR,
} from './test-support';

afterEach(() => vi.useRealTimers());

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
  const response = await plus.ask(server, { act: 'pass', accounts: 4 });
  const { relay, licence } = await response.json();
  return { hasPass: relay !== null, licence };
}

describe('the price list', () => {
  it('is what is on sale, for any page to read and to keep for an hour', async () => {
    const { plus } = await shop();

    const response = await plus.app.request('/v1/plans', {}, plus.env);

    expect(response.headers.get('cache-control')).toBe('public, max-age=3600');
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(await response.json()).toEqual({
      plans: [
        {
          id: 'plus-10',
          accounts: 10,
          monthlyBytes: 1024 ** 4,
          bps: 100_000_000,
          yearly: { amount: 2900, currencies: ['usd', 'eur'] },
        },
        {
          id: 'plus-25',
          accounts: 25,
          monthlyBytes: 2.5 * 1024 ** 4,
          bps: 200_000_000,
          yearly: { amount: 5900, currencies: ['usd', 'eur'] },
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
      plan: 'plus-10',
      paidUntil: NOW + YEAR,
      renews: true,
      isManaged: true,
    });
  });

  it('is one licence however often it is announced, and longer once renewed', async () => {
    const { plus, server, change } = await shop();
    await change();
    await change();

    await change({ items: { data: [period(PRICES['plus-25'], NOW + YEAR)] } });

    const { results } = await plus.db.prepare('SELECT id FROM licences').all();
    const { licence } = await licenceOf(plus, server);
    expect(results).toHaveLength(1);
    expect(licence).toMatchObject({ plan: 'plus-25', paidUntil: NOW + 2 * YEAR });
  });

  it('stays with the server its key took it to', async () => {
    const { plus, server, change } = await shop();
    const next = await party();
    await change();
    const { key } = await (await plus.ask(server, { act: 'key' })).json();
    await plus.ask(next, { act: 'activate', key, accounts: 4 });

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

    await change({ id: 'sub_2', items: { data: [period(PRICES['plus-25'], NOW + YEAR + DAY)] } });

    const again = await licenceOf(plus, server);
    expect(late.hasPass).toBe(true);
    expect(ended).toMatchObject({ hasPass: false, licence: { standing: { state: 'ended' } } });
    expect(again).toMatchObject({ hasPass: true, licence: { plan: 'plus-25' } });
  });

  it('leaves alone a licence that still runs', async () => {
    const { plus, server, change } = await shop();
    await change();

    await change({ id: 'sub_2', items: { data: [period(PRICES['plus-25'])] } });

    const { results } = await plus.db.prepare('SELECT id FROM licences').all();
    expect(results).toHaveLength(2);
    expect((await licenceOf(plus, server)).licence.plan).toBe('plus-10');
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

    await change({ id: 'sub_2', items: { data: [period(PRICES['plus-25'], NOW + 5 * DAY)] } });

    expect(await licenceOf(plus, server)).toMatchObject({
      hasPass: true,
      licence: { plan: 'plus-25' },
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

  it('for something else than a licence is left alone', async () => {
    const { stripe, announce } = await shop();

    const heard = await announce('charge.refunded', { payment_intent: 'pi_9', refunded: true });

    expect(heard.status).toBe(200);
    expect(stripe.asked.map(({ method }) => method)).toEqual(['GET']);
  });
});

describe('an announcement', () => {
  it('nobody signed is refused, whatever it says', async () => {
    const { plus, stripe, server, announce } = await shop();
    const bought = subscription(server.publicKey);
    stripe.subscriptions.set('sub_1', bought);

    const heard = await announce('customer.subscription.created', bought, `t=${NOW},v1=00`);

    expect(heard.status).toBe(401);
    expect(stripe.asked).toEqual([]);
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

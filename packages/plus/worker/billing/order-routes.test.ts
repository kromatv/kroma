import { afterEach, describe, expect, it, vi } from 'vitest';
import { deny, haveRoom, NOW, type Party, party, service } from '../test-support';
import { MONTHLY, PRICES, selling, subscription, YEAR } from './test-support';

afterEach(() => vi.useRealTimers());

const ORDER = `cs_live_${'a'.repeat(58)}`;
const PAID = {
  id: ORDER,
  status: 'complete',
  metadata: { shop: 'kroma-plus' },
  subscription: 'sub_1',
  customer_details: { address: { country: 'CH' } },
};

async function counter() {
  const plus = await service();
  const stripe = selling(plus);
  const ask = async (order = ORDER) => {
    const response = await plus.post('/v1/orders/state', { order });
    return { status: response.status, body: await response.json() };
  };
  const pay = (from: Party | null = null) => {
    stripe.sessions.set(ORDER, PAID);
    stripe.subscriptions.set('sub_1', subscription(from?.publicKey ?? null));
  };
  return { plus, stripe, ask, pay };
}

describe('a purchase made on the site', () => {
  it('opens the page of the payment provider, with no server named', async () => {
    const { plus, stripe } = await counter();

    const response = await plus.post('/v1/orders', { plan: 'plus-family', lang: 'ja' });

    expect(await response.json()).toEqual({ url: 'https://checkout.stripe.com/c/1' });
    expect(stripe.asked[0]?.form).toMatchObject({
      'line_items[0][price]': PRICES['plus-family'],
      'subscription_data[metadata][shop]': 'kroma-plus',
      'metadata[lang]': 'ja',
      expires_at: String(NOW + 3600),
    });
    expect(stripe.asked[0]?.form).not.toHaveProperty(['subscription_data[metadata][server]']);
  });

  it('is paid by the month for whoever wants that', async () => {
    const { plus, stripe } = await counter();

    await plus.post('/v1/orders', { plan: 'plus-home', every: 'month' });

    expect(stripe.asked[0]?.form).toMatchObject({ 'line_items[0][price]': MONTHLY });
  });

  it.each([
    [{ plan: 'plus-circle' }, 409],
    [{ plan: 'plus-family', every: 'month' }, 409],
    [{ plan: 'plus-home', every: 'week' }, 400],
    [{ plan: 'unlimited' }, 400],
  ])('is refused for %j, which is not on sale', async (wanted, status) => {
    const { plus, stripe } = await counter();

    const response = await plus.post('/v1/orders', wanted);

    expect(response.status).toBe(status);
    expect(stripe.asked).toEqual([]);
  });

  it('is refused for a plan there is no room left for', async () => {
    const { plus, stripe } = await counter();
    await haveRoom(plus.db, 1);

    const wide = await plus.post('/v1/orders', { plan: 'plus-family' });
    const narrow = await plus.post('/v1/orders', { plan: 'plus-home' });

    expect([wide.status, narrow.status]).toEqual([409, 200]);
    expect(stripe.asked).toHaveLength(1);
  });

  it('is refused while nothing is on sale', async () => {
    const plus = await service();

    const responses = await Promise.all([
      plus.post('/v1/orders', { plan: 'plus-home' }),
      plus.post('/v1/orders/state', { order: ORDER }),
    ]);

    expect(responses.map(({ status }) => status)).toEqual([409, 404]);
  });

  it('is asked for by the site and by no other', async () => {
    const { plus } = await counter();
    const headers = { origin: 'https://elsewhere.test', 'access-control-request-method': 'POST' };

    const response = await plus.app.request('/v1/orders', { method: 'OPTIONS', headers }, plus.env);

    expect(response.headers.get('access-control-allow-origin')).toBe('https://kroma.tv');
    expect(response.headers.get('access-control-allow-headers')).toBe('content-type');
  });

  it('is refused to a network that asks too often', async () => {
    const { plus, stripe } = await counter();
    plus.env.CALLER_LIMIT = deny();

    const response = await plus.post('/v1/orders', { plan: 'plus-home' });

    expect(response.status).toBe(429);
    expect(stripe.asked).toEqual([]);
  });
});

describe('what became of a purchase', () => {
  it('is a key any server can use, before the payment was announced', async () => {
    const { plus, ask, pay } = await counter();
    const server = await party();
    pay();

    const { body } = await ask();
    const taken = await plus.ask(server, { act: 'activate', key: body.key });

    expect(body).toEqual({
      state: 'ready',
      key: expect.stringMatching(/^KROMA-/),
      plan: 'plus-home',
    });
    expect((await taken.json()).licence).toMatchObject({ paidUntil: NOW + YEAR, isManaged: true });
  });

  it('is the same key when asked again, and one licence', async () => {
    const { plus, ask, pay } = await counter();
    pay();

    const first = await ask();
    const again = await ask();

    const { results } = await plus.db.prepare('SELECT id FROM licences').all();
    expect(again).toEqual(first);
    expect(results).toHaveLength(1);
  });

  it('is no key once a server uses it', async () => {
    const { plus, ask, pay } = await counter();
    pay();
    const { body } = await ask();
    await plus.ask(await party(), { act: 'activate', key: body.key });

    const used = await ask();

    expect(used.body).toEqual({ state: 'used' });
  });

  it('is no key after its server changed it and let it go', async () => {
    const { plus, ask, pay } = await counter();
    const server = await party();
    pay();
    const { body } = await ask();
    await plus.ask(server, { act: 'activate', key: body.key });
    await plus.ask(server, { act: 'release' });

    const released = await ask();

    expect(released.body).toEqual({ state: 'used' });
  });

  it('is no key when it was bought from a server, which has the licence already', async () => {
    const { ask, pay } = await counter();
    pay(await party());

    const bought = await ask();

    expect(bought.body).toEqual({ state: 'used' });
  });

  it('is a key when the server it was bought from had another licence', async () => {
    const { plus, ask, pay } = await counter();
    const server = await party();
    const { key } = await plus.grant('plus-home');
    await plus.ask(server, { act: 'activate', key });
    pay(server);

    const bought = await ask();

    expect(bought.body.state).toBe('ready');
  });

  it.each(['open', 'expired'])('is nothing yet while it is %s', async (status) => {
    const { stripe, ask } = await counter();
    stripe.sessions.set(ORDER, { ...PAID, status, subscription: null });

    const unpaid = await ask();

    expect(unpaid).toEqual({ status: 200, body: { state: 'unpaid' } });
  });

  it('is nothing yet while its payment is not through', async () => {
    const { stripe, ask } = await counter();
    stripe.sessions.set(ORDER, PAID);
    stripe.subscriptions.set('sub_1', subscription(null, { status: 'incomplete' }));

    const unpaid = await ask();

    expect(unpaid.body).toEqual({ state: 'unpaid' });
  });

  it('is an end when it was given back', async () => {
    const { stripe, ask } = await counter();
    stripe.sessions.set(ORDER, PAID);
    stripe.subscriptions.set('sub_1', subscription(null, { status: 'canceled', ended_at: NOW }));

    const ended = await ask();

    expect(ended.body).toEqual({ state: 'ended' });
  });

  it('is an end, and no licence, from a country it is not sold in', async () => {
    const { plus, stripe, ask } = await counter();
    stripe.sessions.set(ORDER, { ...PAID, customer_details: { address: { country: 'FR' } } });

    const ended = await ask();

    const { results } = await plus.db.prepare('SELECT id FROM licences').all();
    expect(ended.body).toEqual({ state: 'ended' });
    expect(results).toEqual([]);
  });

  it('is unknown for a name nobody was given', async () => {
    const { stripe, ask } = await counter();

    const [unknown, malformed] = [await ask(), await ask('cs_live_../../customers/cus_1')];

    expect(unknown).toEqual({ status: 404, body: { error: 'unknown-order' } });
    expect(malformed.status).toBe(400);
    expect(stripe.asked).toHaveLength(1);
  });

  it('is asked for again when the payment provider fails', async () => {
    const { ask } = await counter();
    vi.spyOn(console, 'error').mockReturnValue();
    vi.stubGlobal('fetch', async () => Response.json({}, { status: 503 }));

    const failed = await ask();

    expect(failed.status).toBe(500);
  });
});

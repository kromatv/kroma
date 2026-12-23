import { afterEach, describe, expect, it, vi } from 'vitest';
import { DAY, haveRoom, NOW, type Party, party, type Service, service } from '../test-support';
import { MONTHLY, PRICES, selling, subscription } from './test-support';

afterEach(() => vi.useRealTimers());

describe('buying a licence', () => {
  it('opens a page of the payment provider for that plan and that server', async () => {
    const plus = await service();
    const stripe = selling(plus);
    const server = await party();

    const response = await plus.ask(server, { act: 'buy', plan: 'plus-home' });

    expect(await response.json()).toEqual({ url: 'https://checkout.stripe.com/c/1' });
    expect(stripe.asked).toEqual([
      {
        method: 'POST',
        url: 'https://api.stripe.com/v1/checkout/sessions',
        form: {
          mode: 'subscription',
          'line_items[0][price]': PRICES['plus-home'],
          'line_items[0][quantity]': '1',
          'metadata[shop]': 'kroma-plus',
          'subscription_data[metadata][shop]': 'kroma-plus',
          'subscription_data[metadata][server]': server.publicKey,
          expires_at: String(NOW + 3600),
          success_url: 'https://kroma.tv/plus/thanks?order={CHECKOUT_SESSION_ID}',
          cancel_url: 'https://kroma.tv/plus',
          billing_address_collection: 'required',
          'consent_collection[terms_of_service]': 'required',
        },
      },
    ]);
  });

  it('is paid by the month for a server that asks for it', async () => {
    const plus = await service();
    const stripe = selling(plus);

    await plus.ask(await party(), { act: 'buy', plan: 'plus-home', every: 'month' });

    expect(stripe.asked[0]?.form).toMatchObject({ 'line_items[0][price]': MONTHLY });
  });

  it('is from Stripe in its own name when it is the seller', async () => {
    const plus = await service();
    const stripe = selling(plus);
    plus.env.SELLER = 'stripe';

    await plus.ask(await party(), { act: 'buy', plan: 'plus-home' });

    const form = stripe.asked[0]?.form;
    expect(form).toMatchObject({ 'managed_payments[enabled]': 'true' });
    expect(form).not.toHaveProperty('billing_address_collection');
  });

  it('is refused for a plan that is not on sale', async () => {
    const plus = await service();
    const stripe = selling(plus);

    const response = await plus.ask(await party(), { act: 'buy', plan: 'plus-circle' });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'not-on-sale' });
    expect(stripe.asked).toEqual([]);
  });

  it('is refused while nothing is on sale', async () => {
    const plus = await service();

    const response = await plus.ask(await party(), { act: 'buy', plan: 'plus-home' });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'not-on-sale' });
  });

  it('is refused for a plan there is no room left for', async () => {
    const plus = await service();
    const stripe = selling(plus);
    await haveRoom(plus.db, 1);

    const wide = await plus.ask(await party(), { act: 'buy', plan: 'plus-family' });
    const narrow = await plus.ask(await party(), { act: 'buy', plan: 'plus-home' });

    expect(wide.status).toBe(409);
    expect(await wide.json()).toEqual({ error: 'not-on-sale' });
    expect(narrow.status).toBe(200);
    expect(stripe.asked).toHaveLength(1);
  });

  it('is refused for a plan that is only ever given', async () => {
    const plus = await service();
    const stripe = selling(plus);

    const response = await plus.ask(await party(), { act: 'buy', plan: 'unlimited' });

    expect(response.status).toBe(401);
    expect(stripe.asked).toEqual([]);
  });

  it('is refused while the server has one, and open again once it ended', async () => {
    const plus = await service();
    selling(plus);
    const server = await party();
    const { key } = await plus.grant('plus-home', NOW + DAY);
    await plus.ask(server, { act: 'activate', key });

    const early = await plus.ask(server, { act: 'buy', plan: 'plus-home' });
    vi.setSystemTime((NOW + DAY) * 1000);
    const late = await plus.ask(server, { act: 'buy', plan: 'plus-home' });

    expect(await early.json()).toEqual({ error: 'already-licensed' });
    expect(late.status).toBe(200);
  });
});

async function holdsPaid(plus: Service, server: Party) {
  const { key, id } = await plus.grant('plus-home');
  await plus.ask(server, { act: 'activate', key });
  await plus.db
    .prepare("UPDATE licences SET customer = 'cus_1', subscription = 'sub_1' WHERE id = ?1")
    .bind(id)
    .run();
}

describe('managing a licence', () => {
  it('opens the page of whoever pays for it', async () => {
    const plus = await service();
    const stripe = selling(plus);
    const server = await party();
    await holdsPaid(plus, server);
    stripe.subscriptions.set('sub_1', subscription(server.publicKey));

    const response = await plus.ask(server, { act: 'manage' });

    expect(await response.json()).toEqual({ url: 'https://billing.stripe.com/p/1' });
    expect(stripe.asked.at(-1)?.form).toEqual({
      customer: 'cus_1',
      return_url: 'https://kroma.tv/plus',
    });
  });

  it('offers the changes of the portal the Worker names', async () => {
    const plus = await service();
    const stripe = selling(plus);
    plus.env.PORTAL = 'bpc_1';
    const server = await party();
    await holdsPaid(plus, server);
    stripe.subscriptions.set('sub_1', subscription(server.publicKey));

    await plus.ask(server, { act: 'manage' });

    expect(stripe.asked.at(-1)?.form).toMatchObject({ configuration: 'bpc_1' });
  });

  it('shows the server a licence moved to nothing of who bought it', async () => {
    const plus = await service();
    const stripe = selling(plus);
    const [buyer, holder] = [await party(), await party()];
    await holdsPaid(plus, holder);
    stripe.subscriptions.set('sub_1', subscription(buyer.publicKey));

    const response = await plus.ask(holder, { act: 'manage' });

    expect(await response.json()).toEqual({ url: 'https://billing.stripe.com/p/login/1' });
    expect(stripe.asked.map(({ method }) => method)).toEqual(['GET']);
  });

  it('is refused for a licence that was given, and to a server that has none', async () => {
    const plus = await service();
    selling(plus);
    const [server, other] = [await party(), await party()];
    const { key } = await plus.grant('unlimited');
    await plus.ask(server, { act: 'activate', key });

    const given = await plus.ask(server, { act: 'manage' });
    const none = await plus.ask(other, { act: 'manage' });

    expect([given.status, none.status]).toEqual([409, 409]);
    expect(await given.json()).toEqual({ error: 'not-paid-here' });
  });
});

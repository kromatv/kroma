import { afterEach, describe, expect, it, vi } from 'vitest';
import { GRACE_SECS } from '../standing';
import { NOW, party, service } from '../test-support';
import { PRICES, selling } from './test-support';

afterEach(() => vi.useRealTimers());

describe('buying a licence', () => {
  it('opens a page of the payment provider for that plan and that server', async () => {
    const plus = await service();
    const stripe = selling(plus);
    const server = await party();

    const response = await plus.ask(server, { act: 'buy', plan: 'plus-10' });

    expect(await response.json()).toEqual({ url: 'https://checkout.stripe.com/c/1' });
    expect(stripe.asked).toEqual([
      {
        method: 'POST',
        url: 'https://api.stripe.com/v1/checkout/sessions',
        form: {
          mode: 'subscription',
          'line_items[0][price]': PRICES['plus-10'],
          'line_items[0][quantity]': '1',
          'managed_payments[enabled]': 'true',
          'subscription_data[metadata][server]': server.publicKey,
          expires_at: String(NOW + 3600),
          success_url: 'https://kroma.tv/plus/thanks',
          cancel_url: 'https://kroma.tv/plus',
        },
      },
    ]);
  });

  it.each(['plus-50', 'unlimited'])('is refused for %s, which is not on sale', async (plan) => {
    const plus = await service();
    const stripe = selling(plus);

    const response = await plus.ask(await party(), { act: 'buy', plan });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'not-on-sale' });
    expect(stripe.asked).toEqual([]);
  });

  it('is refused while the server has one, and open again once it ended', async () => {
    const plus = await service();
    selling(plus);
    const server = await party();
    const { key } = await plus.grant('plus-10', NOW);
    await plus.ask(server, { act: 'activate', key, accounts: 4 });

    const early = await plus.ask(server, { act: 'buy', plan: 'plus-10' });
    vi.setSystemTime((NOW + GRACE_SECS) * 1000);
    const late = await plus.ask(server, { act: 'buy', plan: 'plus-10' });

    expect(await early.json()).toEqual({ error: 'already-licensed' });
    expect(late.status).toBe(200);
  });
});

describe('managing a licence', () => {
  it('opens the page of whoever pays for it', async () => {
    const plus = await service();
    const stripe = selling(plus);
    const server = await party();
    const { key, id } = await plus.grant('plus-10');
    await plus.ask(server, { act: 'activate', key, accounts: 4 });
    await plus.db.prepare("UPDATE licences SET customer = 'cus_1' WHERE id = ?1").bind(id).run();

    const response = await plus.ask(server, { act: 'manage' });

    expect(await response.json()).toEqual({ url: 'https://billing.stripe.com/p/1' });
    expect(stripe.asked.at(-1)?.form).toEqual({
      customer: 'cus_1',
      return_url: 'https://kroma.tv/plus',
    });
  });

  it('is refused for a licence that was given, and to a server that has none', async () => {
    const plus = await service();
    selling(plus);
    const [server, other] = [await party(), await party()];
    const { key } = await plus.grant('unlimited');
    await plus.ask(server, { act: 'activate', key, accounts: 4 });

    const given = await plus.ask(server, { act: 'manage' });
    const none = await plus.ask(other, { act: 'manage' });

    expect([given.status, none.status]).toEqual([409, 409]);
    expect(await given.json()).toEqual({ error: 'not-paid-here' });
  });
});

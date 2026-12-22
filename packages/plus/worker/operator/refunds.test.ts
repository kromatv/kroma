import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INVOICED, selling, subscription } from '../billing/test-support';
import { type Operated, operated, textOf } from './test-support';

let desk: Operated;

beforeEach(async () => {
  desk = await operated();
});

afterEach(() => vi.useRealTimers());

async function bought() {
  const { id, server } = await desk.licensed();
  const stripe = selling(desk.plus);
  const ask = fetch;
  vi.stubGlobal('fetch', (asked: string | Request) =>
    asked instanceof Request ? ask(asked) : desk.certs(asked),
  );
  stripe.subscriptions.set('sub_1', subscription(server.publicKey));
  stripe.invoices.set('pi_1', 'sub_1');
  await desk.plus.db
    .prepare("UPDATE licences SET customer = 'cus_1', subscription = 'sub_1' WHERE id = ?1")
    .bind(id)
    .run();
  return { id, server, stripe };
}

describe('a buyer who is paid back', () => {
  it('is offered both ways on a licence that was bought, and only there', async () => {
    const given = await textOf(await desk.read());
    await bought();

    const page = await textOf(await desk.read());

    expect(given).not.toMatch(/pay back/i);
    expect(page).toContain('give a new key, pay back<');
    expect(page).toContain('Pay back the last payment');
    expect(page).toContain('Pay back the months that are left');
  });

  it('gets the payment back, and the page says how much', async () => {
    const { id, stripe } = await bought();

    const page = await textOf(
      await desk.submit(`/operator/licences/${id}/refund`, { share: 'everything' }),
    );

    expect(page).toContain(`EUR ${INVOICED / 100}.00 paid back`);
    expect(stripe.subscriptions.get('sub_1')?.status).toBe('canceled');
  });

  it('gets nothing when no whole month is left', async () => {
    const { id, server, stripe } = await bought();
    const stopped = subscription(server.publicKey, { status: 'canceled' });
    stripe.subscriptions.set('sub_1', stopped);

    const response = await desk.submit(`/operator/licences/${id}/refund`, { share: 'unused' });

    expect(response.status).toBe(409);
    expect(await response.text()).toBe('There is nothing left to pay back.');
  });

  it.each([
    ['a licence that was given', async () => (await desk.licensed()).id],
    ['no licence at all', async () => 'lic_none'],
  ])('is nobody for %s', async (_which, idOf) => {
    await bought();

    const response = await desk.submit(`/operator/licences/${await idOf()}/refund`, {
      share: 'everything',
    });

    expect(response.status).toBe(409);
    expect(await response.text()).toBe('Nobody paid for this licence.');
  });

  it('is told how much of the payment in one of two words', async () => {
    const { id, stripe } = await bought();

    const response = await desk.submit(`/operator/licences/${id}/refund`, { share: 'double' });

    expect(response.status).toBe(400);
    expect(stripe.asked).toEqual([]);
  });
});

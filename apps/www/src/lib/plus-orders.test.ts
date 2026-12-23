// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { activationPage, forgetOrder, keptOrder, orderPage, takeOrder } from './plus-orders';

const ORDER = `cs_live_${'a'.repeat(58)}`;
const KEY = 'KROMA-AAAAA-BBBBB-CCCCC-DDDDD-EEEEE';

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

describe('a purchase', () => {
  it('starts on the page of the payment provider', async () => {
    const fetched = vi.fn<typeof fetch>(async () =>
      Response.json({ url: 'https://checkout.stripe.com/c/1' }),
    );
    vi.stubGlobal('fetch', fetched);

    expect(await orderPage('plus-family', 'month')).toBe('https://checkout.stripe.com/c/1');
    expect(fetched.mock.calls[0]).toEqual([
      'https://plus.kroma.tv/v1/orders',
      expect.objectContaining({
        method: 'POST',
        body: '{"plan":"plus-family","every":"month","lang":"en"}',
      }),
    ]);
  });

  it('goes to no page that is not secure', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ url: 'javascript:alert(1)' }));

    await expect(orderPage('plus-family', 'year')).rejects.toThrow();
  });

  it('is taken out of the address and kept until it is forgotten', () => {
    history.replaceState(null, '', `/plus/thanks?order=${ORDER}&lang=fr`);

    const taken = takeOrder();

    expect(taken).toBe(ORDER);
    expect(location.search).toBe('?lang=fr');
    expect(takeOrder()).toBe(ORDER);
    forgetOrder();
    expect(keptOrder()).toBeNull();
  });

  it.each(['', 'cs_live_short', `${ORDER}/../x`])('is not read from "%s"', (order) => {
    history.replaceState(null, '', `/plus/thanks?order=${encodeURIComponent(order)}`);

    expect(takeOrder()).toBeNull();
  });
});

describe('the page that turns a licence on', () => {
  it.each([
    ['http://192.168.1.50:4040/', 'http://192.168.1.50:4040/admin/remote'],
    ['https://films.example.com/movies?x=1', 'https://films.example.com/admin/remote'],
  ])('is on the server at %s, with the key where no server is sent it', (address, page) => {
    expect(activationPage(address, KEY)).toBe(`${page}#plus=${KEY}`);
  });
});

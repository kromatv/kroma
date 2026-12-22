import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchPlusPlans, type PlusPlan, plusPlanFigures } from './plus-plans';

const PLAN: PlusPlan = {
  id: 'plus-25',
  accounts: 25,
  monthlyBytes: 2.5 * 1024 ** 4,
  bps: 200_000_000,
  yearly: { amount: 5900, currency: 'eur' },
};

const plain = (text: string) => text.replaceAll(/[\u00a0\u202f]/g, ' ');

afterEach(() => vi.unstubAllGlobals());

describe('fetchPlusPlans', () => {
  it('reads the price list of the licence service', async () => {
    const list = { plans: [PLAN], soldIn: ['CH'] };
    const fetched = vi.fn<typeof fetch>(async () => Response.json(list));
    vi.stubGlobal('fetch', fetched);

    const read = await fetchPlusPlans();

    expect(fetched.mock.calls[0]?.[0]).toBe('https://plus.kroma.tv/v1/plans');
    expect(read).toEqual(list);
  });
});

describe('plusPlanFigures', () => {
  it('writes a whole price without cents, in the way of the language', () => {
    expect(plusPlanFigures(PLAN, 'en')).toEqual({
      count: '25',
      size: '2.5 TB',
      speed: '200',
      price: '€59',
    });
    const { size, price } = plusPlanFigures(PLAN, 'fr');
    expect([plain(size), plain(price)]).toEqual(['2,5 To', '59 €']);
  });

  it('keeps the cents of a price that has some', () => {
    const plan = { ...PLAN, yearly: { amount: 2950, currency: 'chf' } };

    expect(plain(plusPlanFigures(plan, 'en').price)).toBe('CHF 29.50');
  });
});

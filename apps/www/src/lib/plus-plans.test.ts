import { afterEach, describe, expect, it, vi } from 'vitest';
import { cheapestPlan, fetchPlusPlans, type PlusPlan, plusPlanFigures } from './plus-plans';

const PLAN: PlusPlan = {
  id: 'plus-family',
  monthlyBytes: 2.5 * 1024 ** 4,
  bps: 200_000_000,
  yearly: { amount: 5900, currencies: ['usd', 'eur', 'chf'] },
  isAvailable: true,
};

const costing = (amount: number): PlusPlan => ({
  ...PLAN,
  yearly: { amount, currencies: ['usd'] },
});

const closed = (amount: number): PlusPlan => ({ ...costing(amount), isAvailable: false });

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

describe('cheapestPlan', () => {
  it('is the one with the lowest price among those on sale', () => {
    const plans = [costing(9900), costing(2900), costing(5900), closed(100)];

    expect(cheapestPlan(plans)).toBe(plans[1]);
  });

  it('is none when nothing is on sale', () => {
    expect(cheapestPlan([closed(2900)])).toBeUndefined();
  });
});

describe('plusPlanFigures', () => {
  it('writes a whole price without cents, in the way of the language', () => {
    expect(plusPlanFigures(PLAN, { locale: 'en', currency: 'eur' })).toMatchObject({
      size: '2.5 TB',
      speed: '200',
      films: '380',
      films4k: '120',
      count: '25',
      price: '€59',
    });
    const { size, price } = plusPlanFigures(PLAN, { locale: 'fr', currency: 'eur' });
    expect([plain(size), plain(price)]).toEqual(['2,5 To', '59 €']);
  });

  it('keeps the cents of a price that has some', () => {
    const plan: PlusPlan = { ...PLAN, yearly: { amount: 2950, currencies: ['chf'] } };

    const { price } = plusPlanFigures(plan, { locale: 'en', currency: 'chf' });

    expect(plain(price)).toBe('CHF 29.50');
  });

  it('rounds a month up, so that twelve of them are never under the price of a year', () => {
    const plan: PlusPlan = { ...PLAN, yearly: { amount: 2900, currencies: ['usd'] } };

    expect(plusPlanFigures(plan, { locale: 'en', currency: 'usd' }).monthly).toBe('$2.42');
  });
});

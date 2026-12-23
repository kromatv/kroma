import { describe, expect, it } from 'vitest';
import { monthlyUse, planFor, roundSize } from './plus-estimate';
import type { PlusPlan } from './plus-plans';

const TERABYTE = 1024 ** 4;

const plan = (id: string, terabytes: number): PlusPlan => ({
  id,
  monthlyBytes: terabytes * TERABYTE,
  bps: 100_000_000,
  yearly: { amount: 2900, currencies: ['usd'] },
  isAvailable: true,
});

const PLANS = [plan('circle', 5), plan('home', 1), plan('family', 2.5)];

describe('monthlyUse', () => {
  it('weighs a month of films, three times heavier in 4K', () => {
    const inHd = monthlyUse({ filmsAWeek: 3, quality: 'hd' });

    expect(inHd).toBe(13 * 7_200_000_000);
    expect(monthlyUse({ filmsAWeek: 3, quality: 'uhd' })).toBe(3 * inHd);
  });
});

describe('planFor', () => {
  it('takes the smallest plan that holds the month, whatever their order', () => {
    expect(planFor(PLANS, TERABYTE / 2)?.id).toBe('home');
    expect(planFor(PLANS, TERABYTE)?.id).toBe('home');
    expect(planFor(PLANS, TERABYTE + 1)?.id).toBe('family');
  });

  it('takes none when the month is larger than every plan', () => {
    expect(planFor(PLANS, 6 * TERABYTE)).toBeUndefined();
  });
});

describe('roundSize', () => {
  it('writes two figures, in terabytes from one terabyte on', () => {
    expect(roundSize(290.6 * 1024 ** 3, 'en')).toBe('290 GB');
    expect(roundSize(TERABYTE, 'en')).toBe('1 TB');
    expect(roundSize(1.26 * TERABYTE, 'en')).toBe('1.3 TB');
  });
});

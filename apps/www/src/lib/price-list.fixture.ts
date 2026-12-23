import type { PlusPlan, PriceList } from './plus-plans';
import type { Fetched } from './use-fetched.hook';

/** The smallest plan, as the licence service sells it. */
export const HOME_PLAN: PlusPlan = {
  id: 'plus-home',
  monthlyBytes: 1024 ** 4,
  bps: 100_000_000,
  yearly: { amount: 2900, currencies: ['usd', 'eur'] },
  isAvailable: true,
};

/** The largest plan, which nobody can buy yet. */
export const CIRCLE_PLAN: PlusPlan = {
  ...HOME_PLAN,
  id: 'plus-circle',
  monthlyBytes: 5 * 1024 ** 4,
  yearly: { amount: 9900, currencies: ['usd', 'eur'] },
  isAvailable: false,
};

/** A price list that has arrived. */
export const selling = (
  plans: readonly PlusPlan[],
  soldIn: readonly string[] = [],
): Fetched<PriceList> => ({ kind: 'ready', value: { plans: [...plans], soldIn: [...soldIn] } });

import { nextMonth } from './calendar';
import { PLANS } from './plans';
import { endOf, OVER_SECS, type Standing, standingOf } from './standing';
import type { Metered } from './rows';

/** What a server is told about the licence it holds. */
export interface View {
  plan: string;
  standing: Standing;
  accounts: { count: number | null; included: number | null; slowedAt: number | null };
  traffic: { used: number; included: number | null; resetsAt: number };
  paidUntil: number | null;
  endsAt: number | null;
  /** Whether a year is taken again on `paidUntil`. */
  renews: boolean;
  /** Whether its administrator can ask for the page that manages it. */
  isManaged: boolean;
}

/** The licence a server holds, as its administrator reads it. */
export function viewOf({ licence, usedBytes }: Metered, now: number): View {
  const plan = PLANS[licence.plan];
  const { overSince } = licence;
  return {
    plan: licence.plan,
    standing: standingOf(licence, { usedBytes, now }),
    accounts: {
      count: licence.accounts,
      included: plan.accounts,
      slowedAt: overSince === null ? null : overSince + OVER_SECS,
    },
    traffic: { used: usedBytes, included: plan.monthlyBytes, resetsAt: nextMonth(now) },
    paidUntil: licence.paidUntil,
    endsAt: endOf(licence),
    renews: licence.renews,
    isManaged: licence.customer !== null,
  };
}

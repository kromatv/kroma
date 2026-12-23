import { nextMonth } from './calendar';
import { PLANS } from './plans';
import { endOf, type Standing, standingOf } from './standing';
import type { Metered } from './rows';

/** What a server is told about the licence it holds. */
export interface View {
  plan: string;
  /** What its administrator chose for the server to be reached by. */
  name: string | null;
  /** The domain of their own that leads to it as well. */
  domain: string | null;
  standing: Standing;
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
  return {
    plan: licence.plan,
    name: licence.name,
    domain: licence.domain,
    standing: standingOf(licence, { usedBytes, now }),
    traffic: { used: usedBytes, included: plan.monthlyBytes, resetsAt: nextMonth(now) },
    paidUntil: licence.paidUntil,
    endsAt: endOf(licence),
    renews: licence.renews,
    isManaged: licence.customer !== null,
  };
}

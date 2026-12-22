import { z } from 'zod';

export const TERABYTE = 1024 ** 4;
const MEGABIT = 1_000_000;

export const PlanId = z.enum(['plus-home', 'plus-family', 'plus-circle', 'unlimited']);
export type PlanId = z.infer<typeof PlanId>;

/** A plan someone can buy: `unlimited` is given, never sold. */
export const SoldPlanId = PlanId.exclude(['unlimited']);
export type SoldPlanId = z.infer<typeof SoldPlanId>;

export interface Plan {
  monthlyBytes: number | null;
  bps: number | null;
}

/** What each plan on sale includes: only what a relay measures itself. */
export const SOLD_PLANS: Readonly<Record<SoldPlanId, { monthlyBytes: number; bps: number }>> = {
  'plus-home': { monthlyBytes: TERABYTE, bps: 100 * MEGABIT },
  'plus-family': { monthlyBytes: 2.5 * TERABYTE, bps: 200 * MEGABIT },
  'plus-circle': { monthlyBytes: 5 * TERABYTE, bps: 300 * MEGABIT },
};

/** What every plan includes, `null` where it has no limit. */
export const PLANS: Readonly<Record<PlanId, Plan>> = {
  ...SOLD_PLANS,
  unlimited: { monthlyBytes: null, bps: null },
};

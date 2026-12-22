import { z } from 'zod';

const TERABYTE = 1_000_000_000_000;
const MEGABIT = 1_000_000;

export const PlanId = z.enum(['plus-10', 'plus-25', 'plus-50', 'unlimited']);
export type PlanId = z.infer<typeof PlanId>;

export interface Plan {
  accounts: number | null;
  monthlyBytes: number | null;
  bps: number | null;
}

/** What each plan includes, `null` where it has no limit. `unlimited` is given, never sold. */
export const PLANS: Readonly<Record<PlanId, Plan>> = {
  'plus-10': { accounts: 10, monthlyBytes: TERABYTE, bps: 100 * MEGABIT },
  'plus-25': { accounts: 25, monthlyBytes: 2.5 * TERABYTE, bps: 200 * MEGABIT },
  'plus-50': { accounts: 50, monthlyBytes: 5 * TERABYTE, bps: 300 * MEGABIT },
  unlimited: { accounts: null, monthlyBytes: null, bps: null },
};

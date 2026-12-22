import { z } from 'zod';
import { PlanId } from './plans';
import { type Hold, type Licence, SLOW_BPS } from './standing';

/** A licence and what the relay carried for it since a given day. */
export interface Metered {
  licence: Licence;
  usedBytes: number;
}

const Row = z.object({
  id: z.string(),
  plan: PlanId,
  paid_until: z.number().nullable(),
  server: z.string().nullable(),
  accounts: z.number().nullable(),
  over_since: z.number().nullable(),
  hold: z.enum(['slowed', 'blocked']).nullable(),
  hold_bps: z.number().nullable(),
  hold_reason: z.string().nullable(),
  note: z.string().nullable(),
  customer: z.string().nullable(),
  subscription: z.string().nullable(),
  renews: z.number(),
  created_at: z.number(),
  used: z.number().default(0),
});
type Row = z.infer<typeof Row>;

/** The columns `meteredOf` reads, from `licences l`. */
export const COLUMNS =
  'l.id, l.plan, l.paid_until, l.server, l.accounts, l.over_since, l.hold, l.hold_bps, l.hold_reason, l.note, l.customer, l.subscription, l.renews, l.created_at';
/** What the relay carried for `l` since the day bound to `?1`. */
export const USED =
  '(SELECT COALESCE(SUM(t.bytes), 0) FROM traffic t WHERE t.licence = l.id AND t.day >= ?1) AS used';

function holdOf({ hold, hold_bps, hold_reason }: Row): Hold | null {
  const reason = hold_reason ?? '';
  if (hold === 'slowed') {
    return { kind: 'slowed', bps: hold_bps ?? SLOW_BPS, reason };
  }
  return hold && { kind: 'blocked', reason };
}

/** Reads one row of `COLUMNS`, with nothing used when it has no `USED`. */
export function meteredOf(raw: unknown): Metered {
  const row = Row.parse(raw);
  return {
    usedBytes: row.used,
    licence: {
      id: row.id,
      plan: row.plan,
      paidUntil: row.paid_until,
      server: row.server,
      accounts: row.accounts,
      overSince: row.over_since,
      hold: holdOf(row),
      note: row.note,
      customer: row.customer,
      subscription: row.subscription,
      renews: row.renews === 1,
      createdAt: row.created_at,
    },
  };
}

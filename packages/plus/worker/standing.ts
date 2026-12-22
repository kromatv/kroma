import { PLANS, type PlanId } from './plans';

const DAY_SECS = 24 * 60 * 60;

/** How long a licence that renews by itself goes on after the last paid day, for a payment that
 *  is late. */
export const GRACE_SECS = 14 * DAY_SECS;

/** How long a server may have more accounts than its plan before it is slowed. */
export const OVER_SECS = 30 * DAY_SECS;

/** What a slowed licence is carried at: enough for one film, not for a crowd. */
export const SLOW_BPS = 4_000_000;

export type Hold =
  | { kind: 'slowed'; bps: number; reason: string }
  | { kind: 'blocked'; reason: string };

export interface Licence {
  id: string;
  plan: PlanId;
  paidUntil: number | null;
  server: string | null;
  accounts: number | null;
  overSince: number | null;
  hold: Hold | null;
  note: string | null;
  /** Who pays for it at the payment provider, and with which subscription. Null when it was
   *  given. */
  customer: string | null;
  subscription: string | null;
  renews: boolean;
  createdAt: number;
}

export type Standing =
  | { state: 'active'; bps: number | null }
  | { state: 'slowed'; bps: number; why: 'volume' | 'accounts' | 'operator'; reason?: string }
  | { state: 'blocked'; reason: string }
  | { state: 'ended' };

export interface Reading {
  usedBytes: number;
  now: number;
}

const isPast = (since: number | null, secs: number, now: number) =>
  since !== null && now >= since + secs;

/** When a licence stops, `null` for one that never does. One that was cancelled, paid back or
 *  given for a time stops on its last day. */
export function endOf({ paidUntil, renews }: Licence): number | null {
  return paidUntil !== null && renews ? paidUntil + GRACE_SECS : paidUntil;
}

function slowedByUse({ plan, overSince }: Licence, { usedBytes, now }: Reading): Standing | null {
  const { monthlyBytes } = PLANS[plan];
  if (monthlyBytes !== null && usedBytes >= monthlyBytes) {
    return { state: 'slowed', bps: SLOW_BPS, why: 'volume' };
  }
  return isPast(overSince, OVER_SECS, now)
    ? { state: 'slowed', bps: SLOW_BPS, why: 'accounts' }
    : null;
}

/** Where a licence stands, given what the relay carried for it this month. */
export function standingOf(licence: Licence, reading: Reading): Standing {
  const { hold, plan } = licence;
  if (hold?.kind === 'blocked') {
    return { state: 'blocked', reason: hold.reason };
  }
  if (isPast(endOf(licence), 0, reading.now)) {
    return { state: 'ended' };
  }
  if (hold) {
    return { state: 'slowed', bps: hold.bps, why: 'operator', reason: hold.reason };
  }
  return slowedByUse(licence, reading) ?? { state: 'active', bps: PLANS[plan].bps };
}

export interface Limit {
  lic: string;
  bps: number | null;
  blocked: boolean;
}

/** What a relay is told about a licence. It hears how fast, never why. */
export function limitOf(lic: string, standing: Standing | null): Limit {
  if (!standing || standing.state === 'blocked' || standing.state === 'ended') {
    return { lic, bps: 0, blocked: true };
  }
  return { lic, bps: standing.bps, blocked: false };
}

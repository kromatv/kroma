import type { Times } from './fleet/places';
import { PLANS, type PlanId } from './plans';

const DAY_SECS = 24 * 60 * 60;

/** How long a licence that renews by itself goes on after the last paid day, for a payment that
 *  is late. */
export const GRACE_SECS = 14 * DAY_SECS;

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
  /** What its owner chose for the server to be reached by, null for the server's own name. */
  name: string | null;
  /** The domain of theirs its owner points at the server's host, null for none. */
  domain: string | null;
  /** Where its owner wants its relays, null for the nearest to the server. */
  place: string | null;
  /** Where the relays are that its server was last told of. */
  ledTo: string;
  /** What its server measured of each place, null until it did. */
  times: Times | null;
  /** Where its relays were before, null when they never moved, and when they left. */
  cameFrom: string | null;
  movedAt: number;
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
  | { state: 'slowed'; bps: number; why: 'volume' | 'operator'; reason?: string }
  | { state: 'blocked'; reason: string }
  | { state: 'ended' };

export interface Reading {
  usedBytes: number;
  now: number;
}

/** When a licence stops, `null` for one that never does. One that was cancelled, paid back or
 *  given for a time stops on its last day. */
export function endOf({ paidUntil, renews }: Licence): number | null {
  return paidUntil !== null && renews ? paidUntil + GRACE_SECS : paidUntil;
}

function standingByUse({ plan }: Licence, { usedBytes }: Reading): Standing {
  const { monthlyBytes, bps } = PLANS[plan];
  return monthlyBytes !== null && usedBytes >= monthlyBytes
    ? { state: 'slowed', bps: SLOW_BPS, why: 'volume' }
    : { state: 'active', bps };
}

/** Where a licence stands, given what the relay carried for it this month. */
export function standingOf(licence: Licence, reading: Reading): Standing {
  const { hold } = licence;
  if (hold?.kind === 'blocked') {
    return { state: 'blocked', reason: hold.reason };
  }
  const end = endOf(licence);
  if (end !== null && reading.now >= end) {
    return { state: 'ended' };
  }
  if (hold) {
    return { state: 'slowed', bps: hold.bps, why: 'operator', reason: hold.reason };
  }
  return standingByUse(licence, reading);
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

import { dayOf, monthStart } from '../calendar';
import { type Standing, standingOf } from '../standing';
import { type View, viewOf } from '../view';
import type { Address, Day, Ledger } from './ledger';

/** How many days of traffic the page draws, today included. */
export const DRAWN_DAYS = 30;

const DAY_SECS = 24 * 60 * 60;

/** One licence as the page shows it. */
export interface Line {
  id: string;
  note: string;
  view: View;
  isInUse: boolean;
  /** Where its server is reached, once the zone shows an address for it. */
  address?: Address;
  /** Who pays for it, as Stripe's dashboard finds them, empty when it was given. */
  customer: string;
  /** The bytes of each drawn day, oldest first, zero for a quiet one. */
  days: number[];
}

/** The whole page: the licences, and what they add up to this month. */
export interface Overview {
  month: string;
  usedBytes: number;
  /** The bytes of each drawn day over every licence, oldest first. */
  days: number[];
  states: Record<Standing['state'], number>;
  lines: Line[];
}

const drawnDay = (now: number, at: number) => dayOf(now - (DRAWN_DAYS - 1 - at) * DAY_SECS);

function bytesPerDay(days: readonly Day[]): Map<string, number> {
  const carried = new Map<string, number>();
  for (const { licence, day, bytes } of days) {
    carried.set(`${licence} ${day}`, bytes);
    carried.set(day, (carried.get(day) ?? 0) + bytes);
  }
  return carried;
}

/** Reads every licence and what it used, as of `now`. */
export async function overviewOf(ledger: Ledger, now: number): Promise<Overview> {
  const drawn = Array.from({ length: DRAWN_DAYS }, (_, at) => drawnDay(now, at));
  const month = monthStart(now);
  const [metered, days, addresses] = await Promise.all([
    ledger.licences(month),
    ledger.days(drawnDay(now, 0)),
    ledger.addresses(),
  ]);
  const carried = bytesPerDay(days);
  const states = { active: 0, slowed: 0, blocked: 0, ended: 0 };
  for (const { licence, usedBytes } of metered) {
    states[standingOf(licence, { usedBytes, now }).state] += 1;
  }
  return {
    month,
    states,
    usedBytes: metered.reduce((total, { usedBytes }) => total + usedBytes, 0),
    days: drawn.map((day) => carried.get(day) ?? 0),
    lines: metered.map((held) => ({
      id: held.licence.id,
      note: held.licence.note ?? '',
      view: viewOf(held, now),
      isInUse: held.licence.server !== null,
      address: addresses.find(({ licence }) => licence === held.licence.id),
      customer: held.licence.customer ?? '',
      days: drawn.map((day) => carried.get(`${held.licence.id} ${day}`) ?? 0),
    })),
  };
}

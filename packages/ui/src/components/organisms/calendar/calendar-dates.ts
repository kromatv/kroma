/** A weekday, `0` for Sunday to `6` for Saturday, as `Date#getDay` counts. */
export type CalendarWeekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

const WEEKDAYS: readonly CalendarWeekday[] = [0, 1, 2, 3, 4, 5, 6];
const DAY_MS = 86_400_000;

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

function utc(year: number, monthIndex: number, day: number): Date {
  const at = new Date(0);
  at.setUTCFullYear(year, monthIndex, day);
  return at;
}

function stamp(at: Date): string {
  return `${pad(at.getUTCFullYear(), 4)}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`;
}

/** Midnight UTC on `date`: the instant `Intl` formats a calendar day from. */
export function instantOf(date: string): Date {
  return utc(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
}

/** The month `date` is in. */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** The first day of `month`. */
export function firstOf(month: string): string {
  return `${month}-01`;
}

/** The last day of `month`. */
export function lastOf(month: string): string {
  return addDays(firstOf(monthAfter(month, 1)), -1);
}

export function addDays(date: string, days: number): string {
  const at = instantOf(date);
  at.setUTCDate(at.getUTCDate() + days);
  return stamp(at);
}

/** The month `months` away from `month`. */
export function monthAfter(month: string, months: number): string {
  return stamp(utc(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + months, 1)).slice(
    0,
    7,
  );
}

/** The same day of the month `months` away, clamped to that month's length. */
export function addMonths(date: string, months: number): string {
  const month = monthAfter(monthOf(date), months);
  const last = lastOf(month);
  const day = `${month}-${date.slice(8, 10)}`;
  return day > last ? last : day;
}

/** Two dates, the earlier one first. */
export const ordered = (a: string, b: string): readonly [string, string] =>
  a <= b ? [a, b] : [b, a];

/** The weekday of `date`, `0` for Sunday. */
export function weekdayOf(date: string): number {
  return instantOf(date).getUTCDay();
}

/** The seven weekdays in the order a week starting on `weekStart` lays them out. */
export function daysOfWeek(weekStart: CalendarWeekday): readonly CalendarWeekday[] {
  return [...WEEKDAYS.slice(weekStart), ...WEEKDAYS.slice(0, weekStart)];
}

/** The first day of the week `date` is in. */
export function weekStartOf(date: string, weekStart: CalendarWeekday): string {
  return addDays(date, -((weekdayOf(date) - weekStart + 7) % 7));
}

interface WeekLayout {
  weekStart: CalendarWeekday;
  fixedWeeks: boolean;
}

/** `month` as whole weeks, each seven dates, the days of the months either side
 *  filling the first and the last. */
export function weeksOf(month: string, { weekStart, fixedWeeks }: WeekLayout) {
  const start = weekStartOf(firstOf(month), weekStart);
  const days = (instantOf(lastOf(month)).getTime() - instantOf(start).getTime()) / DAY_MS + 1;
  const count = fixedWeeks ? 6 : Math.ceil(days / 7);
  return Array.from({ length: count }, (_, row) =>
    WEEKDAYS.map((at) => addDays(start, row * 7 + at)),
  );
}

/** The ISO 8601 week `date` is in: the week of its Thursday, counted from the
 *  week holding the year's first Thursday. */
export function isoWeekOf(date: string): number {
  const thursday = addDays(date, 3 - ((weekdayOf(date) + 6) % 7));
  const firstOfYear = instantOf(`${thursday.slice(0, 4)}-01-01`);
  return Math.floor((instantOf(thursday).getTime() - firstOfYear.getTime()) / DAY_MS / 7) + 1;
}

const PART = { year: 4, month: 2, day: 2 } as const;

function zonedToday(timeZone: string, at: number): string | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(at);
    const read = (type: keyof typeof PART) =>
      pad(Number(parts.find((part) => part.type === type)?.value), PART[type]);
    return `${read('year')}-${read('month')}-${read('day')}`;
  } catch {
    return null;
  }
}

/** The date it is in `timeZone`, an IANA name, or on the device's clock without
 *  one or where the engine cannot read that zone. */
export function todayIn(timeZone: string | undefined, at = Date.now()): string {
  const zoned = timeZone ? zonedToday(timeZone, at) : null;
  if (zoned) {
    return zoned;
  }
  const local = new Date(at);
  return stamp(utc(local.getFullYear(), local.getMonth(), local.getDate()));
}

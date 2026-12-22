const DAY_LENGTH = 'YYYY-MM-DD'.length;
const MONTH_LENGTH = 'YYYY-MM'.length;

/** The UTC day a moment falls on, as `YYYY-MM-DD`. */
export function dayOf(now: number): string {
  return new Date(now * 1000).toISOString().slice(0, DAY_LENGTH);
}

/** The first day of the UTC month a moment falls in. */
export function monthStart(now: number): string {
  return `${dayOf(now).slice(0, MONTH_LENGTH)}-01`;
}

/** When the next UTC month starts, in unix seconds. */
export function nextMonth(now: number): number {
  const date = new Date(now * 1000);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) / 1000;
}

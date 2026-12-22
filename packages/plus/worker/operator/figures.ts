import type { Money } from '../billing/give-back';

const UNITS = ['B', 'kB', 'MB', 'GB', 'TB', 'PB'];
const STEP = 1024;
const MEGABIT = 1_000_000;
const DAY_LENGTH = 'YYYY-MM-DD'.length;

/** A number of bytes as a KROMA server writes it, in steps of 1024: `1.25 TB`. */
export function bytesText(bytes: number): string {
  const power = bytes < 1 ? 0 : Math.min(UNITS.length - 1, Math.floor(Math.log2(bytes) / 10));
  const value = Number((bytes / STEP ** power).toPrecision(3));
  return `${value} ${UNITS[power]}`;
}

/** A speed in megabits a second, `no limit` for `null`. */
export function speedText(bps: number | null): string {
  return bps === null ? 'no limit' : `${Number((bps / MEGABIT).toPrecision(3))} Mb/s`;
}

/** An amount of money with its currency: `EUR 29.00`. */
export function moneyText({ amount, currency }: Money): string {
  const written = new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
  });
  const { maximumFractionDigits: digits = 0 } = written.resolvedOptions();
  return written.format(amount / 10 ** digits).replace('\u00a0', ' ');
}

/** The UTC day of a moment, `for life` for `null`. */
export function dateText(at: number | null): string {
  return at === null ? 'for life' : new Date(at * 1000).toISOString().slice(0, DAY_LENGTH);
}

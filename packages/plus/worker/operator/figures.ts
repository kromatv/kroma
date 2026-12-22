const UNITS = ['B', 'kB', 'MB', 'GB', 'TB', 'PB'];
const STEP = 1000;
const MEGABIT = 1_000_000;
const DAY_LENGTH = 'YYYY-MM-DD'.length;

/** A number of bytes as a person reads it, in thousands: `1.25 TB`. */
export function bytesText(bytes: number): string {
  const power = bytes < 1 ? 0 : Math.min(UNITS.length - 1, Math.floor(Math.log10(bytes) / 3));
  const value = Number((bytes / STEP ** power).toPrecision(3));
  return `${value} ${UNITS[power]}`;
}

/** A speed in megabits a second, `no limit` for `null`. */
export function speedText(bps: number | null): string {
  return bps === null ? 'no limit' : `${Number((bps / MEGABIT).toPrecision(3))} Mb/s`;
}

/** The UTC day of a moment, `for life` for `null`. */
export function dateText(at: number | null): string {
  return at === null ? 'for life' : new Date(at * 1000).toISOString().slice(0, DAY_LENGTH);
}

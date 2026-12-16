import type { CalendarEntry } from '@kromatv/client/requests';
import { monthKey, monthLabel } from '@kromatv/core';

/** A calendar entry that names the day it airs. */
export type DatedEntry = CalendarEntry & { airDate: string };

/** One month of the calendar: its key, its name and what airs in it. */
export interface CalendarMonth {
  key: string;
  label: string;
  items: DatedEntry[];
}

function isDated(entry: CalendarEntry): entry is DatedEntry {
  return Boolean(entry.airDate);
}

/** The calendar's dated entries, kept in order and grouped by the month they
 *  air in. */
export function calendarMonths(entries: readonly CalendarEntry[], locale: string): CalendarMonth[] {
  const months: CalendarMonth[] = [];
  for (const entry of entries.filter(isDated)) {
    const key = monthKey(entry.airDate);
    const last = months.at(-1);
    if (last?.key === key) {
      last.items.push(entry);
    } else {
      months.push({ key, label: monthLabel(entry.airDate, locale), items: [entry] });
    }
  }
  return months;
}

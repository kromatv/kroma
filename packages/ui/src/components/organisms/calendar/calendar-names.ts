import { intlLocale } from '@kromatv/i18n';
import { firstOf, instantOf, type CalendarWeekday } from './calendar-dates';
import { localeWeekStart } from './calendar-week-start';

/** What a calendar writes, in the reader's language: every word and every
 *  number comes from `Intl`, built once per locale. */
export interface CalendarNames {
  caption: (month: string) => string;
  fullDate: (date: string) => string;
  dayNumber: (date: string) => string;
  count: (n: number) => string;
  monthName: (month: string) => string;
  weekdayShort: (day: CalendarWeekday) => string;
  weekdayLong: (day: CalendarWeekday) => string;
  weekStart: CalendarWeekday;
}

const A_SUNDAY = '2026-11-29';

/** A formatter writing a calendar day in `locale`, or null where the engine
 *  cannot build one. */
export function dateFormat(
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat | null {
  try {
    return new Intl.DateTimeFormat(intlLocale(locale), { ...options, timeZone: 'UTC' });
  } catch {
    return null;
  }
}

function numberFormat(locale: string): Intl.NumberFormat | null {
  try {
    return new Intl.NumberFormat(intlLocale(locale), { useGrouping: false });
  } catch {
    return null;
  }
}

function numberWriter(locale: string): (n: number) => string {
  const format = numberFormat(locale);
  return (n) => format?.format(n) ?? String(n);
}

/** `date` as `format` writes it, or `fallback` where the engine has no format. */
export function formatDate(
  format: Intl.DateTimeFormat | null,
  date: string,
  fallback: string,
): string {
  return format?.format(instantOf(date)) ?? fallback;
}

function weekdayName(format: Intl.DateTimeFormat | null) {
  return (day: CalendarWeekday) => {
    const at = instantOf(A_SUNDAY);
    at.setUTCDate(at.getUTCDate() + day);
    return format?.format(at) ?? String(day);
  };
}

/** Every formatter a calendar reads, for `locale`. */
export function calendarNames(locale: string): CalendarNames {
  const caption = dateFormat(locale, { year: 'numeric', month: 'long' });
  const full = dateFormat(locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const month = dateFormat(locale, { month: 'long' });
  const count = numberWriter(locale);
  return {
    caption: (at) => formatDate(caption, firstOf(at), at),
    fullDate: (date) => formatDate(full, date, date),
    dayNumber: (date) => count(Number(date.slice(8, 10))),
    count,
    monthName: (at) => formatDate(month, firstOf(at), at.slice(5, 7)),
    weekdayShort: weekdayName(dateFormat(locale, { weekday: 'short' })),
    weekdayLong: weekdayName(dateFormat(locale, { weekday: 'long' })),
    weekStart: localeWeekStart(locale),
  };
}

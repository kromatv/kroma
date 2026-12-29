import type { SectionArrival } from '@kromatv/client/media';
import { intlLocale, type Translate } from '@kromatv/i18n';

const DAY_MS = 86_400_000;
const WEEK = 7;

const midnight = (at: Date) => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();

function daysBefore(day: Date, now: Date): number {
  return Math.round((midnight(now) - midnight(day)) / DAY_MS);
}

/** Where and when an arrival is told: in whose words, and against which day. */
export interface Reading {
  t: Translate;
  locale: string;
  now: Date;
}

/** The day `at` as a heading: today, yesterday, the weekday within the week, else the date. */
export function arrivalDay(at: string, { t, locale, now }: Readonly<Reading>): string {
  const day = new Date(at);
  const ago = daysBefore(day, now);
  if (ago <= 0) {
    return t('content.dayToday');
  }
  if (ago === 1) {
    return t('content.dayYesterday');
  }
  const shown: Intl.DateTimeFormatOptions =
    ago < WEEK ? { weekday: 'long' } : { day: 'numeric', month: 'short' };
  return day.toLocaleDateString(intlLocale(locale), shown);
}

/** The day an arrival is told under, and whether the arrival beside it has another. */
export interface ArrivalDay {
  day: string;
  opens: boolean;
}

/** The {@link ArrivalDay} of each of `arrivals`, in their order. */
export function arrivalDays(
  arrivals: readonly (SectionArrival | undefined)[],
  reading: Readonly<Reading>,
): ArrivalDay[] {
  const days = arrivals.map((arrival) => (arrival ? arrivalDay(arrival.at, reading) : ''));
  return days.map((day, index) => ({ day, opens: day !== days[index - 1] }));
}

/** What is new in a show: its season, or `note` where several episodes came at once. */
export const arrivalNote = (
  t: Translate,
  { note, arrival }: Readonly<{ note?: string | null; arrival?: SectionArrival }>,
): string =>
  !arrival || arrival.count > 1 ? (note ?? '') : t('content.season', { number: arrival.season });

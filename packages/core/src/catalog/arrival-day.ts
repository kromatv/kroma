import type { SectionArrival } from '@kromatv/client/media';
import { intlLocale, type Translate } from '@kromatv/i18n';
import { sentenceCase } from '../format/airdate';
import { relativeTimeFormat } from '../format/relative-time';

const DAY_MS = 86_400_000;
const MONTH = 30;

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

/** When `at` was, as a line under a new episode: "New today", "New yesterday", "3 days ago", and
 * the date past a month. */
export function arrivalDay(at: string, { t, locale, now }: Readonly<Reading>): string {
  const day = new Date(at);
  const ago = daysBefore(day, now);
  if (ago <= 0) {
    return t('content.newToday');
  }
  if (ago === 1) {
    return t('content.newYesterday');
  }
  const relative = ago < MONTH ? relativeTimeFormat(locale, { numeric: 'auto' }) : null;
  return relative
    ? sentenceCase(relative.format(-ago, 'day'), locale)
    : day.toLocaleDateString(intlLocale(locale), { day: 'numeric', month: 'short' });
}

/** What is new in a show: "Season 1, episode 7", or `note` where several episodes came at once. */
export const arrivalNote = (
  t: Translate,
  { note, arrival }: Readonly<{ note?: string | null; arrival?: SectionArrival }>,
): string => {
  if (!arrival || arrival.count > 1) {
    return note ?? '';
  }
  const { season, episode } = arrival;
  return t('content.seasonEpisode', { season, episode });
};

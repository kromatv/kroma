import { daysFromToday } from '@kromatv/core';
import { intlLocale } from '@kromatv/i18n';

/** `airDate` as `locale` writes it, or null for none and for a day gone by where
 * the reader is. */
export function upcomingDate(
  airDate: string | null,
  locale: string,
  now: Date = new Date(),
): string | null {
  if (!airDate || daysFromToday(airDate, now) < 0) {
    return null;
  }
  return new Date(`${airDate}T00:00:00`).toLocaleDateString(intlLocale(locale));
}

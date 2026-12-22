import { intlLocale } from '@kromatv/i18n';

/** `airDate` as `locale` writes it, or null for none and for a day gone by. */
export function upcomingDate(
  airDate: string | null,
  locale: string,
  now: Date = new Date(),
): string | null {
  if (!airDate || airDate < now.toISOString().slice(0, 10)) {
    return null;
  }
  return new Date(`${airDate}T00:00:00`).toLocaleDateString(intlLocale(locale));
}

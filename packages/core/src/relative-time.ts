import { intlLocale } from '@kromatv/i18n';

/** The engine's `Intl.RelativeTimeFormat` for `locale`, or null where it has
 *  none: Hermes, so the iOS and Android apps, and Chromium before 71. */
export function relativeTimeFormat(
  locale: string,
  options?: Intl.RelativeTimeFormatOptions,
): Intl.RelativeTimeFormat | null {
  try {
    return new Intl.RelativeTimeFormat(intlLocale(locale), options);
  } catch {
    return null;
  }
}

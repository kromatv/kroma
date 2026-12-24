import type { useT } from '#mobile/lib/i18n';

const MINUTE_MS = 60_000;

/** How long ago `at` was, in the words of the interface: Hermes ships no
 * `Intl.RelativeTimeFormat`. */
export function timeSince(t: ReturnType<typeof useT>, at: number): string {
  const minutes = Math.round((Date.now() - at) / MINUTE_MS);
  if (minutes < 1) {
    return t('time.justNow');
  }
  if (minutes < 60) {
    return t('time.minutesAgo', { n: minutes });
  }
  const hours = Math.round(minutes / 60);
  return hours < 24
    ? t('time.hoursAgo', { n: hours })
    : t('time.daysAgo', { n: Math.round(hours / 24) });
}

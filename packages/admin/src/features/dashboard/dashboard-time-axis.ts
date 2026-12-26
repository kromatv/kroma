import { intlLocale, type Locale, type Translate } from '@kromatv/i18n';

interface Language {
  locale: Locale;
  t: Translate;
}

const MINUTE_SEC = 60;
const DAY_MS = 86_400_000;

const SPAN_STYLES: readonly { upToMs: number; style: Intl.DateTimeFormatOptions }[] = [
  { upToMs: 2 * DAY_MS, style: { hour: 'numeric', minute: '2-digit' } },
  { upToMs: 8 * DAY_MS, style: { weekday: 'short', hour: 'numeric', minute: '2-digit' } },
  { upToMs: 400 * DAY_MS, style: { day: 'numeric', month: 'short' } },
];

const YEARS_STYLE: Intl.DateTimeFormatOptions = { month: 'short', year: 'numeric' };

function agoName(agoMs: number, t: Translate): string {
  const seconds = Math.round(agoMs / 1000);
  if (seconds < 1) {
    return t('format.justNow');
  }
  return `−${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function styleFor(spanMs: number): Intl.DateTimeFormatOptions {
  return SPAN_STYLES.find((entry) => spanMs <= entry.upToMs)?.style ?? YEARS_STYLE;
}

/** What the bottom axis of a metrics chart calls each sample, from the epoch
 *  milliseconds it was taken at. A live window counts back from its newest
 *  sample (`−1:30`, then `à l'instant`); a stored one reads the clock, with
 *  the weekday across a week, the date across a year, the month beyond. */
export function timeAxisNames(
  times: readonly number[],
  stepSec: number,
  { locale, t }: Language,
): string[] {
  const newest = Math.max(...times);
  if (stepSec < MINUTE_SEC) {
    return times.map((ms) => agoName(newest - ms, t));
  }
  const format = new Intl.DateTimeFormat(intlLocale(locale), styleFor(newest - Math.min(...times)));
  return times.map((ms) => format.format(ms));
}

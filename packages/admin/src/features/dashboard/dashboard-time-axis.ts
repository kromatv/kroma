import { intlLocale, type Locale, type Translate } from '@kromatv/i18n';
import type { Format } from '@kromatv/ui';
import type { TimeShape } from '@kromatv/ui/intl';

interface Language extends Pick<Format, 'time'> {
  locale: Locale;
  t: Translate;
}

const MINUTE_SEC = 60;
const DAY_MS = 86_400_000;

const CLOCK_SPANS: readonly { upToMs: number; shape: TimeShape }[] = [
  { upToMs: 2 * DAY_MS, shape: { hour: 'numeric', minute: '2-digit' } },
  { upToMs: 8 * DAY_MS, shape: { weekday: 'short', hour: 'numeric', minute: '2-digit' } },
];

const YEAR_SPAN_MS = 400 * DAY_MS;
const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
const MONTH: Intl.DateTimeFormatOptions = { month: 'short', year: 'numeric' };

function agoName(agoMs: number, t: Translate): string {
  const seconds = Math.round(agoMs / 1000);
  if (seconds < 1) {
    return t('format.justNow');
  }
  return `−${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function writerFor(spanMs: number, { locale, time }: Language): (ms: number) => string {
  const shape = CLOCK_SPANS.find((entry) => spanMs <= entry.upToMs)?.shape;
  if (shape) {
    return (ms) => time(ms, shape) ?? '';
  }
  const format = new Intl.DateTimeFormat(intlLocale(locale), spanMs <= YEAR_SPAN_MS ? DATE : MONTH);
  return (ms) => format.format(ms);
}

/** What the bottom axis of a metrics chart calls each sample, from the epoch
 *  milliseconds it was taken at. A live window counts back from its newest
 *  sample (`−1:30`, then `à l'instant`); a stored one reads the clock, with
 *  the weekday across a week, the date across a year, the month beyond. */
export function timeAxisNames(
  times: readonly number[],
  stepSec: number,
  language: Language,
): string[] {
  const newest = times.at(-1) ?? 0;
  if (stepSec < MINUTE_SEC) {
    return times.map((ms) => agoName(newest - ms, language.t));
  }
  return times.map(writerFor(newest - (times[0] ?? 0), language));
}

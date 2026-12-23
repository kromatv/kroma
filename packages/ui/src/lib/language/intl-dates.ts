import { intlLocale, type Locale } from '@kromatv/i18n';
import { builtOnce } from './built-once';
import type { Language } from './language';
import { twoDigits } from './two-digits';

type Timestamp = string | number | null | undefined;

const MINUTE_MS = 60_000;
const HOUR = 60;
const DAY = 24 * HOUR;

const LADDER = [
  { unit: 'minute', minutes: 1, below: HOUR },
  { unit: 'hour', minutes: HOUR, below: DAY },
  { unit: 'day', minutes: DAY, below: 30 * DAY },
] as const;

// `Intl.RelativeTimeFormat` is Chromium 71 and the legacy television tier
// floors at 53, so an absent one falls through to the absolute date rather
// than taking the app down.
const relativeFormat = builtOnce(
  (locale: Locale) =>
    new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto', style: 'short' }),
);

// `dateStyle` is Chromium 76, and the legacy television tier runs engines older
// than that; Hermes without full ICU refuses it too. Both throw at construction
// rather than ignoring it, so a plain numeric bag stands in.
const shortDate = builtOnce(
  (locale: Locale) => new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'short' }),
);

const numericDate = builtOnce(
  (locale: Locale) =>
    new Intl.DateTimeFormat(intlLocale(locale), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }),
);

const stampFormat = builtOnce(
  (locale: Locale) =>
    new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'medium', timeStyle: 'short' }),
);

const deviceClock = builtOnce(
  (locale: undefined) =>
    new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hour12: false }),
);

function epochOf(at: Timestamp): number | null {
  if (at === null || at === undefined || at === '') {
    return null;
  }
  return typeof at === 'number' ? at : Date.parse(at);
}

function relativeLabel(locale: Locale, minutes: number): string | null {
  const step = LADDER.find(({ below }) => minutes < below);
  const format = step && relativeFormat(locale);
  return format ? format.format(-Math.floor(minutes / step.minutes), step.unit) : null;
}

function dateLabel(locale: Locale, then: number): string {
  const format = shortDate(locale) ?? numericDate(locale);
  return format?.format(then) ?? new Date(then).toISOString().slice(0, 10);
}

/** The wall clock's reading, `20:15`: 24-hour, two-digit, in the device's
 *  locale, falling back to plain digits on an engine without `Intl`. */
export function formatClock(date: Date): string {
  return (
    deviceClock(undefined)?.format(date) ??
    `${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`
  );
}

/** A timestamp written out in full: the date and the time of day, in the
 *  locale's own order. Where [`formatElapsed`] answers "how long ago", this
 *  answers "when", which is what a log wants: two rows a minute apart both read
 *  "2 days ago", and a reader auditing a history needs to tell them apart. */
export function formatStamp(locale: Locale, at: Timestamp): string | null {
  const then = epochOf(at);
  if (then === null || Number.isNaN(then)) {
    return null;
  }
  return (
    stampFormat(locale)?.format(then) ?? new Date(then).toISOString().slice(0, 16).replace('T', ' ')
  );
}

/** How long ago a timestamp was, in words, from an ISO string or epoch
 *  milliseconds: `il y a 5 min`, `hier`,
 *  `jamais` for a null. Beyond a month it becomes a short absolute date, since
 *  "il y a 74 j" is no longer something anyone counts. Takes `now` so a caller
 *  can pin it; tests should.
 *
 *  The ladder itself is `Intl.RelativeTimeFormat`, which already knows every
 *  language's wording and gives French "avant-hier" for free. Only the three
 *  cases it has no notion of are catalog keys: no timestamp at all, one it
 *  cannot read, and "just now" (it renders zero as the current unit, "this
 *  minute", rather than an elapsed one). */
export function formatElapsed(
  { locale, t }: Language,
  at: Timestamp,
  now: number = Date.now(),
): string {
  const then = epochOf(at);
  if (then === null) {
    return t('format.never');
  }
  if (Number.isNaN(then)) {
    return t('format.unknownTime');
  }
  const minutes = Math.floor((now - then) / MINUTE_MS);
  if (minutes < 1) {
    return t('format.justNow');
  }
  return relativeLabel(locale, minutes) ?? dateLabel(locale, then);
}

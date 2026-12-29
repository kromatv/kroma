import { intlLocale, type Locale } from '@kromatv/i18n';
import { builtOnce } from './built-once';
import type { Language } from './language';
import { plainTime, type TimeReader, timeWriter } from './time-format';

export type Timestamp = string | number | null | undefined;

/** The parts of a time of day to write. The hour is always one of them. */
export type TimeShape = Intl.DateTimeFormatOptions &
  Required<Pick<Intl.DateTimeFormatOptions, 'hour'>>;

interface Look {
  styled: Intl.DateTimeFormatOptions;
  inParts: TimeShape;
}

const TIME: Look = {
  styled: { timeStyle: 'short' },
  inParts: { hour: 'numeric', minute: '2-digit' },
};
const STAMP: Look = {
  styled: { dateStyle: 'medium', timeStyle: 'short' },
  inParts: { year: 'numeric', month: 'short', day: 'numeric', ...TIME.inParts },
};

const MINUTE_MS = 60_000;
const HOUR = 60;
const DAY = 24 * HOUR;

const LADDER = [
  { unit: 'minute', minutes: 1, below: HOUR },
  { unit: 'hour', minutes: HOUR, below: DAY },
  { unit: 'day', minutes: DAY, below: 30 * DAY },
] as const;

// `Intl.RelativeTimeFormat` is Chromium 71 and the oldest televisions are 53: without it the
// absolute date is shown.
const relativeFormat = builtOnce(
  (locale: Locale) =>
    new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto', style: 'short' }),
);

// `dateStyle` is Chromium 76, and Hermes without full ICU refuses it: both throw when the
// formatter is built.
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

// A style knows how a language writes its own clock, `09:07` in French and `9:07` in Spanish. Put
// on the other one it keeps the zero, `09:07 AM`, which nobody writes.
function shapesOf({ styled, inParts }: Look, { timeFormat }: TimeReader) {
  return timeFormat === '12h' ? [inParts] : [styled, inParts];
}

function epochOf(at: Timestamp): number | null {
  if (at === null || at === undefined || at === '') {
    return null;
  }
  return typeof at === 'number' ? at : Date.parse(at);
}

function readable(at: Timestamp): number | null {
  const then = epochOf(at);
  return then === null || Number.isNaN(then) ? null : then;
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

/** A time of day as the reader writes one: `10:38 PM`, `22:38`. `shape` adds
 *  the seconds or the weekday, `null` a moment nobody can read. */
export function formatTime(reader: TimeReader, at: Timestamp, shape?: TimeShape): string | null {
  const then = readable(at);
  if (then === null) {
    return null;
  }
  const writer = timeWriter(reader, shape ? [shape] : shapesOf(TIME, reader));
  return writer?.format(then) ?? plainTime(new Date(then), reader.timeFormat);
}

/** A timestamp written out in full: the date and the time of day, in the
 *  locale's own order. Where [`formatElapsed`] answers "how long ago", this
 *  answers "when", which is what a log wants: two rows a minute apart both read
 *  "2 days ago", and a reader auditing a history needs to tell them apart. */
export function formatStamp(reader: TimeReader, at: Timestamp): string | null {
  const then = readable(at);
  if (then === null) {
    return null;
  }
  return (
    timeWriter(reader, shapesOf(STAMP, reader))?.format(then) ??
    new Date(then).toISOString().slice(0, 16).replace('T', ' ')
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

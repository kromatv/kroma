import type { TimeFormat } from '@kromatv/client/accounts';
import { deviceLanguageTags, intlLocale } from '@kromatv/i18n';
import { builtOnce } from './built-once';
import { twoDigits } from './two-digits';

/** Who a time of day is written for: their language, and the clock they read,
 *  `null` for the one their language is written with. */
export interface TimeReader {
  locale: string;
  timeFormat: TimeFormat | null;
}

const CYCLES: Readonly<Record<TimeFormat, readonly Intl.DateTimeFormatOptions[]>> = {
  '12h': [{ hourCycle: 'h12' }, { hour12: true }],
  '24h': [{ hourCycle: 'h23' }, { hour12: false }],
};
const ITS_OWN: readonly Intl.DateTimeFormatOptions[] = [{}];

const NOT_FIGURES = /\D+/g;
const LANGUAGE = /^[a-z]+/i;
const REGION = /-(?:[a-z]{2}|\d{3})(?:-|$)/i;

const kept = new Map<string, Intl.DateTimeFormat | null>();

const regionFormat = builtOnce(
  (tag: string) => new Intl.DateTimeFormat(intlLocale(tag), { hour: 'numeric', minute: '2-digit' }),
);

// Engines differ in which option they hear: Chromium before 73 skips `hourCycle`, Hermes skips it
// beside `timeStyle`, and `hour12: false` writes midnight as 24 on some. So the formatter is read
// back rather than trusted.
function clockOf(format: Intl.DateTimeFormat): TimeFormat | null {
  const at = (hour: number) => format.format(new Date(2026, 0, 1, hour, 38));
  const figuresAt = (hour: number) => at(hour).replace(NOT_FIGURES, '');
  if (at(10) === at(22)) {
    return null;
  }
  if (figuresAt(10) === figuresAt(22)) {
    return '12h';
  }
  return figuresAt(0) < figuresAt(1) ? '24h' : null;
}

function built(
  locale: string,
  shape: Intl.DateTimeFormatOptions,
  cycle: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat | null {
  try {
    return new Intl.DateTimeFormat(intlLocale(locale), { ...shape, ...cycle });
  } catch {
    return null;
  }
}

function firstOnClock(
  { locale, timeFormat }: TimeReader,
  shapes: readonly Intl.DateTimeFormatOptions[],
): Intl.DateTimeFormat | null {
  const cycles = timeFormat ? CYCLES[timeFormat] : ITS_OWN;
  const formats = shapes.flatMap((shape) => cycles.map((cycle) => built(locale, shape, cycle)));
  const onClock = formats.find((format) => {
    const clock = format && clockOf(format);
    return clock && clock === (timeFormat ?? clock);
  });
  return onClock ?? null;
}

/** The first of `shapes` this engine writes on the reader's clock, or `null`
 *  when it writes none of them so. Each shape holds an hour. */
export function timeWriter(
  reader: TimeReader,
  shapes: readonly Intl.DateTimeFormatOptions[],
): Intl.DateTimeFormat | null {
  const key = JSON.stringify([reader.locale, reader.timeFormat, shapes]);
  const known = kept.get(key);
  if (known !== undefined) {
    return known;
  }
  const made = firstOnClock(reader, shapes);
  kept.set(key, made);
  return made;
}

/** A time of day in plain figures, for an engine that cannot write one. */
export function plainTime(at: Date, timeFormat: TimeFormat | null): string {
  const hours = at.getHours();
  const minutes = twoDigits(at.getMinutes());
  if (timeFormat === '12h') {
    return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
  }
  return `${twoDigits(hours)}:${minutes}`;
}

const languageOf = (tag: string) => LANGUAGE.exec(tag.toLowerCase())?.[0];

function regionClock(tag: string): TimeFormat | null {
  const format = regionFormat(tag);
  return format && clockOf(format);
}

/** The clock read where the device says it is: `24h` for `en-GB`, `12h` for
 *  `en-US`. A region of another language than the one on screen counts only for
 *  `24h`: an English screen in `fr-CH` reads 20:15, a French one in `en-US` keeps
 *  the habit of French. `null` when the language alone decides. */
export function regionTimeFormat(locale: string): TimeFormat | null {
  const tags = deviceLanguageTags().filter((tag) => REGION.test(tag));
  const ownRegion = tags.find((tag) => languageOf(tag) === languageOf(locale));
  if (ownRegion) {
    return regionClock(ownRegion);
  }
  const [elsewhere] = tags;
  return elsewhere && regionClock(elsewhere) === '24h' ? '24h' : null;
}

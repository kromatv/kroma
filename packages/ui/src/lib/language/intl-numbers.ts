import { intlLocale, type Locale, type Translate } from '@kromatv/i18n';
import { builtOnce } from './built-once';
import type { Language } from './language';

const SIZES = [
  'format.size.bytes',
  'format.size.kilobytes',
  'format.size.megabytes',
  'format.size.gigabytes',
  'format.size.terabytes',
  'format.size.petabytes',
] as const;

const NUMBER_SAMPLE = /^12(\D?)345(\D)6$/u;

interface Separators {
  readonly groupSeparator: string;
  readonly decimalSeparator: string;
}

function separators(t: Translate): Separators {
  const [, groupSeparator = ',', decimalSeparator = '.'] =
    NUMBER_SAMPLE.exec(t('format.numberSample')) ?? [];
  return { groupSeparator, decimalSeparator };
}

const countFormat = builtOnce((locale: Locale) => new Intl.NumberFormat(intlLocale(locale)));

const decimalFormats = builtOnce((digits: number) =>
  builtOnce(
    (locale: Locale) =>
      new Intl.NumberFormat(intlLocale(locale), {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
        useGrouping: false,
      }),
  ),
);

function groupDigits(n: number, { groupSeparator, decimalSeparator }: Separators): string {
  const [whole = '', fraction] = String(Math.abs(n)).split('.');
  const head = whole.length % 3 || 3;
  const groups = [whole.slice(0, head)];
  for (let at = head; at < whole.length; at += 3) {
    groups.push(whole.slice(at, at + 3));
  }
  const tail = fraction ? `${decimalSeparator}${fraction.slice(0, 3)}` : '';
  return `${n < 0 ? '-' : ''}${groups.join(groupSeparator)}${tail}`;
}

/** A count with the locale's grouping: `1 064` in French, `1,064` in English. */
export function formatCount({ locale, t }: Language, n: number): string {
  return countFormat(locale)?.format(n) ?? groupDigits(n, separators(t));
}

/** A fixed-point number with the locale's decimal separator: `1,5` in French,
 *  `1.5` in English. Grouping is off: these sit in tabular columns beside a
 *  unit, where a thousands separator reads as a second number. */
export function decimal({ locale, t }: Language, n: number, digits = 1): string {
  return (
    decimalFormats(digits)?.(locale)?.format(n) ??
    n.toFixed(digits).replace('.', separators(t).decimalSeparator)
  );
}

/** A byte size in the locale's units: `1,5 Go` in French, `1.5 GB` in English.
 *  Zero and negatives render as the smallest unit rather than empty. */
export function formatBytes(language: Language, bytes: number): string {
  const counted = Math.max(bytes || 0, 0);
  // Clamped at both ends: a fractional byte count logs negative, and an
  // unclamped index would divide by 1024 to the minus one and read a
  // half-byte transfer rate back as 512.
  const step = Math.floor(Math.log(counted) / Math.log(1024));
  const i = Math.max(0, Math.min(SIZES.length - 1, step));
  const v = counted / 1024 ** i;
  const size = decimal(language, v, v >= 100 || i <= 1 ? 0 : 1);
  return language.t(SIZES[i] ?? SIZES[0], { size });
}

/** A size already counted in gigabytes, such as a budget a reader picks, in
 *  the locale's unit and without a forced decimal: `40 Go` in French, `40 GB`
 *  in English. {@link formatBytes} is for a measured byte count. */
export function formatGigabytes(language: Language, gigabytes: number): string {
  return language.t('format.size.gigabytes', { size: formatCount(language, gigabytes) });
}

/** A throughput figure, one decimal, no unit: the caller supplies `Mb/s`. */
export function formatMbps(language: Language, n: number): string {
  return decimal(language, n || 0, 1);
}

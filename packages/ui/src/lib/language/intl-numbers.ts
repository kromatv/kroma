import { intlLocale, type Locale, type Translate } from '@kromatv/i18n';
import { builtOnce } from './built-once';
import type { Language } from './language';

const SIZES = [
  ['format.size.bytes', 0],
  ['format.size.kilobytes', 0],
  ['format.size.megabytes', 1],
  ['format.size.gigabytes', 1],
  ['format.size.terabytes', 1],
  ['format.size.petabytes', 1],
] as const;

const [SMALLEST, ...LARGER] = SIZES;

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
  const digits = String(Math.abs(n));
  const whole = String(Math.trunc(Math.abs(n)));
  const groups: string[] = [];
  for (let end = whole.length; end > 0; end -= 3) {
    groups.unshift(whole.slice(Math.max(end - 3, 0), end));
  }
  const tail = digits.slice(whole.length, whole.length + 4).replace('.', decimalSeparator);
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
  let size = Math.max(bytes || 0, 0);
  let unit: (typeof SIZES)[number] = SMALLEST;
  for (const larger of LARGER) {
    if (size < 1024) {
      break;
    }
    size /= 1024;
    unit = larger;
  }
  const [key, digits] = unit;
  return language.t(key, { size: decimal(language, size, size >= 100 ? 0 : digits) });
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

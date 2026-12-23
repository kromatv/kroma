import { FILM_BYTES, type PlusPlan } from '#site/lib/plus-plans';

const WEEKS_A_MONTH = 52 / 12;
const GIGABYTE = 1024 ** 3;
const TERABYTE = 1024 ** 4;

/** As many films as the slider goes up to: eight a day. */
export const MOST_FILMS_A_WEEK = 56;

/** How much somebody says they watch away from home. */
export interface Watching {
  filmsAWeek: number;
  quality: keyof typeof FILM_BYTES;
}

/** What that weighs in a month, in bytes. */
export function monthlyUse({ filmsAWeek, quality }: Watching): number {
  return filmsAWeek * WEEKS_A_MONTH * FILM_BYTES[quality];
}

/** The smallest plan that holds `bytes` a month, whether or not it can be bought now. */
export function planFor(plans: readonly PlusPlan[], bytes: number): PlusPlan | undefined {
  return plans
    .filter(({ monthlyBytes }) => monthlyBytes >= bytes)
    .sort((one, other) => one.monthlyBytes - other.monthlyBytes)[0];
}

/** A size to two figures, in the unit people know it by. */
export function roundSize(bytes: number, locale: string): string {
  const isLarge = bytes >= TERABYTE;
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: isLarge ? 'terabyte' : 'gigabyte',
    maximumSignificantDigits: 2,
  }).format(bytes / (isLarge ? TERABYTE : GIGABYTE));
}

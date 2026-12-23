import { site } from '@kromatv/site-meta';
import { z } from 'zod';
import { fetchJson } from '#site/lib/fetch-json';

const TERABYTE = 1024 ** 4;
const MEGABIT = 1_000_000;
const MONTHS = 12;

const FILM_BPS = 8 * MEGABIT;

/** What a film of two hours weighs in each quality: eight megabits a second in HD, three times
 *  that in 4K. */
export const FILM_BYTES = {
  hd: (FILM_BPS / 8) * 2 * 60 * 60,
  uhd: (FILM_BPS / 8) * 3 * 2 * 60 * 60,
};

const PlusPlan = z.object({
  id: z.string(),
  monthlyBytes: z.number(),
  bps: z.number(),
  yearly: z.object({ amount: z.number(), currencies: z.tuple([z.string()], z.string()) }),
  isAvailable: z.boolean().default(true),
});
export type PlusPlan = z.infer<typeof PlusPlan>;

const PriceList = z.object({ plans: z.array(PlusPlan), soldIn: z.array(z.string()) });
export type PriceList = z.infer<typeof PriceList>;

/** The KROMA+ plans on sale now, none before the first sale opens, and the countries a buyer
 *  may live in. */
export function fetchPlusPlans(signal?: AbortSignal): Promise<PriceList> {
  return fetchJson(`${site.plusUrl}/v1/plans`, { schema: PriceList, signal });
}

/** The plan that costs least among those anybody can buy now. */
export function cheapestPlan(plans: readonly PlusPlan[]): PlusPlan | undefined {
  return plans
    .filter(({ isAvailable }) => isAvailable)
    .sort((one, other) => one.yearly.amount - other.yearly.amount)[0];
}

/** A plan's figures as `locale` writes them, its price in `currency`, how many films go through it
 *  in a month in each quality, and how many in HD at once. */
export function plusPlanFigures(
  { monthlyBytes, bps, yearly }: PlusPlan,
  { locale, currency }: Readonly<{ locale: string; currency: string }>,
) {
  const written = (value: number, options: Intl.NumberFormatOptions) =>
    new Intl.NumberFormat(locale, options).format(value);
  const money = (cents: number) =>
    written(cents / 100, {
      style: 'currency',
      currency,
      minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    });
  const films = (bytes: number) => written(Math.floor(monthlyBytes / bytes / 10) * 10, {});
  return {
    size: written(monthlyBytes / TERABYTE, { style: 'unit', unit: 'terabyte' }),
    speed: written(bps / MEGABIT, {}),
    films: films(FILM_BYTES.hd),
    films4k: films(FILM_BYTES.uhd),
    count: written(Math.floor(bps / FILM_BPS), {}),
    price: money(yearly.amount),
    monthly: money(Math.ceil(yearly.amount / MONTHS)),
  };
}

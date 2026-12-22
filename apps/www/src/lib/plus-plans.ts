import { site } from '@kromatv/site-meta';
import { z } from 'zod';
import { fetchJson } from '#site/lib/fetch-json';

const TERABYTE = 1024 ** 4;
const MEGABIT = 1_000_000;
const MONTHS = 12;

const PlusPlan = z.object({
  id: z.string(),
  accounts: z.number(),
  monthlyBytes: z.number(),
  bps: z.number(),
  yearly: z.object({ amount: z.number(), currencies: z.tuple([z.string()], z.string()) }),
});
export type PlusPlan = z.infer<typeof PlusPlan>;

const PriceList = z.object({ plans: z.array(PlusPlan), soldIn: z.array(z.string()) });
export type PriceList = z.infer<typeof PriceList>;

/** The KROMA+ plans on sale now, none before the first sale opens, and the countries a buyer
 *  may live in. */
export function fetchPlusPlans(signal?: AbortSignal): Promise<PriceList> {
  return fetchJson(`${site.plusUrl}/v1/plans`, { schema: PriceList, signal });
}

const EURO = 'AD AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MC MT NL PT SI SK SM VA'.split(
  ' ',
);
const CURRENCIES = new Map([
  ...EURO.map((region) => [region, 'eur'] as const),
  ['CH', 'chf'],
  ['LI', 'chf'],
]);

/** Which of a plan's currencies a visitor pays in, from the languages their browser asks for:
 *  its first when none of them is theirs. */
export function currencyFor(
  [fallback, ...others]: PlusPlan['yearly']['currencies'],
  languages: readonly string[],
): string {
  const [region] = languages.flatMap((tag) => new Intl.Locale(tag).region ?? []);
  const theirs = CURRENCIES.get(region ?? '');
  return others.find((currency) => currency === theirs) ?? fallback;
}

/** A plan's figures as `locale` writes them, its price in `currency`. */
export function plusPlanFigures(
  { accounts, monthlyBytes, bps, yearly }: PlusPlan,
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
  return {
    count: written(accounts, {}),
    size: written(monthlyBytes / TERABYTE, { style: 'unit', unit: 'terabyte' }),
    speed: written(bps / MEGABIT, {}),
    price: money(yearly.amount),
    monthly: money(Math.ceil(yearly.amount / MONTHS)),
  };
}

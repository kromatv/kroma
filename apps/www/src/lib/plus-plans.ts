import { site } from '@kromatv/site-meta';
import { z } from 'zod';
import { fetchJson } from '#site/lib/fetch-json';

const TERABYTE = 1024 ** 4;
const MEGABIT = 1_000_000;

const PlusPlan = z.object({
  id: z.string(),
  accounts: z.number(),
  monthlyBytes: z.number(),
  bps: z.number(),
  yearly: z.object({ amount: z.number(), currency: z.string() }),
});
export type PlusPlan = z.infer<typeof PlusPlan>;

const PriceList = z.object({ plans: z.array(PlusPlan), soldIn: z.array(z.string()) });
export type PriceList = z.infer<typeof PriceList>;

/** The KROMA+ plans on sale now, none before the first sale opens, and the countries a buyer
 *  may live in. */
export function fetchPlusPlans(signal?: AbortSignal): Promise<PriceList> {
  return fetchJson(`${site.plusUrl}/v1/plans`, { schema: PriceList, signal });
}

/** A plan's figures as `locale` writes them. */
export function plusPlanFigures({ accounts, monthlyBytes, bps, yearly }: PlusPlan, locale: string) {
  const whole = yearly.amount % 100 === 0;
  const written = (value: number, options: Intl.NumberFormatOptions) =>
    new Intl.NumberFormat(locale, options).format(value);
  return {
    count: written(accounts, {}),
    size: written(monthlyBytes / TERABYTE, { style: 'unit', unit: 'terabyte' }),
    speed: written(bps / MEGABIT, {}),
    price: written(yearly.amount / 100, {
      style: 'currency',
      currency: yearly.currency,
      minimumFractionDigits: whole ? 0 : 2,
    }),
  };
}

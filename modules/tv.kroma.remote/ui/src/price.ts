import { currencyFor, deviceLanguageTags } from '@kromatv/i18n';
import type { Price } from './api.gen';

/** A price as `locale` writes it, in the reader's own currency when it is set in that one, and
 *  with no decimals when it is a whole amount. */
export function priceIn(locale: string, { amount, currencies }: Price): string {
  const [first = 'usd', ...others] = currencies;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currencyFor([first, ...others], deviceLanguageTags()),
    minimumFractionDigits: amount % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount / 100);
}

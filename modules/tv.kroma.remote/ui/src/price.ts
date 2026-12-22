import type { Price } from './api.gen';

/** A price as `locale` writes it, with no decimals when it is a whole amount. */
export function priceIn(locale: string, { amount, currency }: Price): string {
  const whole = amount % 100 === 0;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount / 100);
}

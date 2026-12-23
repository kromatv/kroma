import { currencyFor, deviceLanguageTags, intlLocale } from '@kromatv/i18n';
import { getLocale } from '#site/lib/i18n';
import { type PlusPlan, plusPlanFigures } from '#site/lib/plus-plans';

/** A plan's figures in the language of the page, its price in the money of the visitor. */
export function planFiguresHere(plan: PlusPlan) {
  return plusPlanFigures(plan, {
    locale: intlLocale(getLocale()),
    currency: currencyFor(plan.yearly.currencies, deviceLanguageTags()),
  });
}

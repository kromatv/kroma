import { currencyFor, deviceLanguageTags, intlLocale } from '@kromatv/i18n';
import { getLocale } from '#site/lib/i18n';
import { dueFor, type Every, type PlusPlan, plusPlanFigures } from '#site/lib/plus-plans';

/** A plan's figures in the language of the page, its price every `every` in the money of the
 *  visitor. */
export function planFiguresHere(plan: PlusPlan, every: Every) {
  return plusPlanFigures(plan, {
    every,
    locale: intlLocale(getLocale()),
    currency: currencyFor(dueFor(plan, every).currencies, deviceLanguageTags()),
  });
}

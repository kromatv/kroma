import { intlLocale } from '@kromatv/i18n';
import { getLocale } from '#site/lib/i18n';

/** Names in one sentence, joined the way the language of the page joins them. */
export function listed(names: readonly string[]): string {
  return new Intl.ListFormat(intlLocale(getLocale())).format(names);
}

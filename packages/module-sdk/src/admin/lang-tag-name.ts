import { countryName, langBase, langRegion, offeredLang } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';

/** A language tag named in full for `locale`: the catalog's name where it has
 * one for the tag ("Français (France)" for `fr-FR`), else the language's with
 * the region's ("Anglais (États-Unis)" for `en-US`), else the tag itself. */
export function langTagName(t: Translate, tag: string, locale?: string): string {
  const offered = offeredLang(tag);
  if (!offered) {
    return tag;
  }
  const language = t(`lang.${offered}`);
  const region = langRegion(tag);
  if (!region || offered !== langBase(tag)) {
    return language;
  }
  return t('common.languageRegion', { language, region: countryName(region, locale) });
}

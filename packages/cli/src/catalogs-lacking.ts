import type { Layout } from '@kromatv/i18n-tools';

/** A module's messages, by locale. */
export type Catalogs = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

const SOURCE_LOCALE = 'en';

function owed(catalogs: Catalogs): [string, Readonly<Record<string, unknown>>][] {
  const source = catalogs[SOURCE_LOCALE];
  return source ? [[SOURCE_LOCALE, source]] : Object.entries(catalogs);
}

function worded(catalog: Readonly<Record<string, unknown>>, key: string): boolean {
  return key in catalog || `${key}_other` in catalog;
}

function catalogPath(locale: string, layout: Layout): string {
  return layout === 'flat' ? `locales/${locale}.json` : `locales/${locale}/`;
}

/** The catalogs that owe words for `key` and have none, as paths in the module
 *  laid out as `layout` says. A module is written in English and any other
 *  language that lacks a message reads it in English, so English alone owes it
 *  where the module ships English, and every catalog does where it does not. */
export function catalogsLacking(catalogs: Catalogs, key: string, layout: Layout): string[] {
  return owed(catalogs)
    .filter(([, catalog]) => !worded(catalog, key))
    .map(([locale]) => catalogPath(locale, layout));
}

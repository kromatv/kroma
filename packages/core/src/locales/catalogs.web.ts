import type { Catalog, DeferredCatalogs } from '@kromatv/i18n';
import catalogFiles from 'virtual:kroma-catalog-files';
import localeNames from 'virtual:kroma-locale-names';

// The Vite half; `catalogs.ts` beside it is Metro's. No catalog ships up front.
// What the locale set needs before a single screen renders is each language's
// name for itself, one string per language, which the catalogs plugin reads off
// the folders (see `@kromatv/core/vite`). Every catalog file arrives with the
// chunk that names its keys, or through `lazy` on a miss.
export const catalogs: Record<string, Catalog> = {};

export const names: Readonly<Record<string, string>> | undefined = localeNames;

export const deferred: DeferredCatalogs = {};

const fetched = (file: string, locale: string) => async (): Promise<Catalog> => {
  const { sources } = await import('./catalog-files');
  return { ...(await sources[file]?.[locale]?.()) };
};

const inEachLanguage = (file: string) =>
  Object.fromEntries(Object.keys(localeNames).map((locale) => [locale, fetched(file, locale)]));

export const lazy = Object.fromEntries(catalogFiles.map((file) => [file, inEachLanguage(file)]));

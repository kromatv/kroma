import { matchLocale } from '@kromatv/i18n';
import en from '#open/locales/en.json';

export type Words = typeof en;

/** What the page needs to speak the reader's language. */
export interface Language {
  lang: string;
  t: (key: keyof Words) => string;
}

const FILES = import.meta.glob<Partial<Words>>('../locales/*.json', {
  eager: true,
  import: 'default',
});

const CATALOGS = new Map(
  Object.entries(FILES).map(([path, words]) => [path.replace(/^.*\/|\.json$/g, ''), words]),
);

/** The first language of `tags` the page is written in, and English where that has no translation. */
export function languageFor(tags: readonly string[]): Language {
  const offered = [...CATALOGS.keys()];
  const lang = tags.map((tag) => matchLocale(offered, tag)).find((match) => match) ?? 'en';
  const words = { ...en, ...CATALOGS.get(lang) };
  return { lang, t: (key) => words[key] };
}

import { matchLocale } from './locales';

/** What a page needs to speak its reader's language. */
export interface PageLanguage<Key extends string> {
  lang: string;
  t: (key: Key) => string;
}

/** The languages of a site of one page. `files` is its catalogs by path, as `import.meta.glob`
 *  gives them, each named after its language. The answer takes a reader's tags, best first, and
 *  speaks `english` where no catalog has the word. */
export function pageLanguages<Key extends string>(
  files: Record<string, Partial<Record<Key, string>>>,
  english: Record<Key, string>,
): (tags: readonly string[]) => PageLanguage<Key> {
  const catalogs = new Map(
    Object.entries(files).map(([path, words]) => [path.replace(/^.*\/|\.json$/g, ''), words]),
  );
  const offered = [...catalogs.keys()];
  return (tags) => {
    const lang = tags.map((tag) => matchLocale(offered, tag)).find(Boolean) ?? 'en';
    const words = catalogs.get(lang);
    return { lang, t: (key) => words?.[key] ?? english[key] };
  };
}

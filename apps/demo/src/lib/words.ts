import { type PageLanguage, pageLanguages } from '@kromatv/i18n';
import en from '#demo/locales/en.json';

const FILES = import.meta.glob<Partial<typeof en>>('../locales/*.json', {
  eager: true,
  import: 'default',
});

/** What the page needs to speak the reader's language. */
export type Language = PageLanguage<keyof typeof en>;

/** The first language of the reader's tags the page is written in, else English. */
export const languageFor = pageLanguages(FILES, en);

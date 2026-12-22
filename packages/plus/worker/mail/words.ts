import { z } from 'zod';
import ar from './locales/ar.json';
import de from './locales/de.json';
import en from './locales/en.json';
import es from './locales/es.json';
import fr from './locales/fr.json';
import ja from './locales/ja.json';
import ko from './locales/ko.json';
import pt from './locales/pt.json';
import vi from './locales/vi.json';
import zhHans from './locales/zh-Hans.json';

/** A language a letter can be written in: those of the site. */
export const Lang = z.enum(['ar', 'de', 'en', 'es', 'fr', 'ja', 'ko', 'pt', 'vi', 'zh-Hans']);
export type Lang = z.infer<typeof Lang>;

export type Words = typeof en;

const CATALOGS: Readonly<Record<Lang, Partial<Words>>> = {
  ar,
  de,
  en,
  es,
  fr,
  ja,
  ko,
  pt,
  vi,
  'zh-Hans': zhHans,
};

/** What the letters say in `lang`, in English where it has no translation. */
export const wordsIn = (lang: Lang): Words => ({ ...en, ...CATALOGS[lang] });

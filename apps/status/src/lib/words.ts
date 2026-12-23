import { createLocales } from '@kromatv/i18n';
import ar from '#status/locales/ar.json';
import de from '#status/locales/de.json';
import en from '#status/locales/en.json';
import es from '#status/locales/es.json';
import fr from '#status/locales/fr.json';
import ja from '#status/locales/ja.json';
import ko from '#status/locales/ko.json';
import pt from '#status/locales/pt.json';
import vi from '#status/locales/vi.json';
import zhHans from '#status/locales/zh-Hans.json';

export type Words = typeof en;

const CATALOGS = { en, fr, de, es, pt, vi, ja, ko, 'zh-Hans': zhHans, ar } satisfies Record<
  string,
  Partial<Words>
>;

export type Lang = keyof typeof CATALOGS;

/** The languages of the page, each by its own name. */
export const languages = createLocales(
  {
    en: 'English',
    fr: 'Français',
    de: 'Deutsch',
    es: 'Español',
    pt: 'Português',
    vi: 'Tiếng Việt',
    ja: '日本語',
    ko: '한국어',
    'zh-Hans': '简体中文',
    ar: 'العربية',
  },
  'en',
);

/** What the page says in `lang`, in English where that has no translation. */
export const wordsIn = (lang: Lang): Words => ({ ...en, ...CATALOGS[lang] });

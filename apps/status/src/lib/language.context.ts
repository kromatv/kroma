import { interpolate } from '@kromatv/i18n';
import { createContext, useContext } from 'react';
import { type Speaker, speaker } from '#status/lib/say';
import { type Lang, type Words, wordsIn } from '#status/lib/words';

/** What a part of the page needs to speak the reader's language. */
export interface Language {
  lang: Lang;
  say: Speaker;
  t: (key: keyof Words, vars?: Record<string, string>) => string;
}

export function languageOf(lang: Lang): Language {
  const words = wordsIn(lang);
  return { lang, say: speaker(lang), t: (key, vars) => interpolate(words[key], vars) };
}

export const LanguageContext = createContext<Language>(languageOf('en'));

export const useLanguage = () => useContext(LanguageContext);

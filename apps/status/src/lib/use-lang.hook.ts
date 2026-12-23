import { directionOf } from '@kromatv/i18n';
import { useEffect, useState } from 'react';
import { type Lang, languages, wordsIn } from '#status/lib/words';

const KEPT = 'kroma-status-language';

const chosen = () => languages.detectLocale(localStorage.getItem(KEPT));

/** The reader's language: the one they chose here before, or else the one of their browser. */
export function useLang(): [Lang, (lang: string) => void] {
  const [lang, setLang] = useState(chosen);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = directionOf(lang);
    document.title = wordsIn(lang).page_title;
  }, [lang]);
  const choose = (next: string) => {
    localStorage.setItem(KEPT, next);
    setLang(chosen());
  };
  return [lang, choose];
}

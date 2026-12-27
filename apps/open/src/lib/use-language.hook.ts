import { deviceLanguageTags, directionOf } from '@kromatv/i18n';
import { useEffect, useState } from 'react';
import { type Language, languageFor } from '#open/lib/words';

/** The reader's language, which the document says too. */
export function useLanguage(): Language {
  const [language] = useState(() => languageFor(deviceLanguageTags()));
  useEffect(() => {
    document.documentElement.lang = language.lang;
    document.documentElement.dir = directionOf(language.lang);
    document.title = language.t('page_title');
  }, [language]);
  return language;
}

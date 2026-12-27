import { describe, expect, it } from 'vitest';
import { languageFor } from '#open/lib/words';

describe('languageFor', () => {
  it.each([
    [['fr-CH', 'en'], 'fr', "Ouvrir dans l'app"],
    [['nl', 'pt-BR'], 'pt', 'Abrir no app'],
    [['zh-CN'], 'zh-Hans', '在应用中打开'],
    [['nl'], 'en', 'Open in the app'],
    [[], 'en', 'Open in the app'],
  ])('answers a reader of %j in %s', (tags, lang, button) => {
    const language = languageFor(tags);

    expect(language.lang).toBe(lang);
    expect(language.t('open_app')).toBe(button);
  });

  it('is written in ten languages, none of them in English twice', () => {
    const tags = ['en', 'fr', 'de', 'es', 'pt', 'vi', 'ja', 'ko', 'zh-Hans', 'ar'];

    expect(new Set(tags.map((tag) => languageFor([tag]).t('caution'))).size).toBe(10);
  });
});

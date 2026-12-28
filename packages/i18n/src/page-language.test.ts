import { describe, expect, it } from 'vitest';
import { pageLanguages } from './page-language';

const ENGLISH = { hello: 'Hello', bye: 'Goodbye' };
const FILES = {
  '../locales/en.json': ENGLISH,
  '../locales/fr.json': { hello: 'Bonjour' },
  '../locales/zh-Hans.json': { hello: '你好', bye: '再见' },
};

describe('pageLanguages', () => {
  it.each([
    [['fr-CH', 'en'], 'fr', 'Bonjour'],
    [['nl', 'zh-Hans-CN'], 'zh-Hans', '你好'],
    [['nl'], 'en', 'Hello'],
    [[], 'en', 'Hello'],
  ])('answers a reader of %j in %s', (tags, lang, hello) => {
    const language = pageLanguages(FILES, ENGLISH)(tags);

    expect(language.lang).toBe(lang);
    expect(language.t('hello')).toBe(hello);
  });

  it('speaks English where the catalog has no word', () => {
    expect(pageLanguages(FILES, ENGLISH)(['fr']).t('bye')).toBe('Goodbye');
  });
});

import { describe, expect, it } from 'vitest';
import { parsePolicy } from './policy';
import { shelfOf } from './shelf';
import { startLocale } from './start';

const POLICY = '{ "source": "en", "locales": { "fr": {} } }';

function shelfHolding(files: Record<string, string>) {
  return shelfOf(
    'loc',
    Object.entries(files).map(([path, body]) => ({ path: `loc/${path}`, body })),
  );
}

function policy() {
  const parsed = parsePolicy(POLICY);
  if (!parsed.ok) {
    throw new Error(parsed.error);
  }
  return parsed.policy;
}

describe('startLocale', () => {
  it('starts a language with an empty first file when the source names no language', () => {
    const shelf = shelfHolding({ 'i18n.json': POLICY, 'en/nav.json': '{ "nav.home": "Home" }' });

    const started = startLocale(shelf, policy(), 'de');

    expect(started).toBe(true);
    expect(JSON.parse(shelf.files.get('loc/de/nav.json') ?? '')).toEqual({});
    expect(JSON.parse(shelf.files.get('loc/i18n.json') ?? '').locales.de).toEqual({
      stage: 'draft',
    });
  });

  it('names the language in itself, in the source and in the stable languages only', () => {
    const named = '{ "source": "en", "locales": { "fr": { "stage": "stable" }, "nl": {} } }';
    const parsed = parsePolicy(named);
    const shelf = shelfHolding({
      'i18n.json': named,
      'en/lang.json': '{ "lang.en": "English", "lang.fr": "French" }',
      'fr/lang.json': '{ "lang.en": "Anglais" }',
      'nl/lang.json': '{ "lang.en": "Engels" }',
    });
    const nameIn = (locale: string) =>
      JSON.parse(shelf.files.get(`loc/${locale}/lang.json`) ?? '{}')['lang.de'];

    const started = parsed.ok && startLocale(shelf, parsed.policy, 'de');

    expect(started).toBe(true);
    expect(['de', 'en', 'fr', 'nl'].map(nameIn)).toEqual([
      'Deutsch',
      'German',
      'Allemand',
      undefined,
    ]);
  });

  it('keeps the name the source and a stable language already have for it', () => {
    const named = '{ "source": "en", "locales": { "fr": { "stage": "stable" } } }';
    const parsed = parsePolicy(named);
    const english = '{ "lang.de": "High German", "lang.en": "English" }';
    const french = '{ "lang.de": "Haut allemand" }';
    const shelf = shelfHolding({
      'i18n.json': named,
      'en/lang.json': english,
      'fr/lang.json': french,
    });

    const started = parsed.ok && startLocale(shelf, parsed.policy, 'de');

    expect(started).toBe(true);
    expect(shelf.files.get('loc/en/lang.json')).toBe(english);
    expect(shelf.files.get('loc/fr/lang.json')).toBe(french);
  });

  it('names a language Intl has no name for by its tag, in the file its namespace names', () => {
    const english = '{ "lang.en": "English" }';
    const shelf = shelfHolding({ 'i18n.json': POLICY, 'en/words.json': english });

    const started = startLocale(shelf, policy(), 'xx');

    expect(started).toBe(true);
    expect(JSON.parse(shelf.files.get('loc/en/lang.json') ?? '')).toEqual({ 'lang.xx': 'xx' });
    expect(JSON.parse(shelf.files.get('loc/xx/lang.json') ?? '')).toEqual({ 'lang.xx': 'xx' });
  });

  it('lists a language of a project whose source holds no message yet', () => {
    const shelf = shelfHolding({ 'i18n.json': POLICY });

    expect(startLocale(shelf, policy(), 'de')).toBe(true);
    expect([...shelf.files.keys()]).toEqual(['loc/i18n.json']);
  });

  it('starts nothing for a language the project has, or without an i18n.json', () => {
    const listed = startLocale(shelfHolding({ 'i18n.json': POLICY }), policy(), 'fr');
    const unread = startLocale(shelfHolding({}), policy(), 'de');

    expect([listed, unread]).toEqual([false, false]);
  });
});

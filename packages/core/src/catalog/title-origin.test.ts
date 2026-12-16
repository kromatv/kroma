import { describe, expect, it } from 'vitest';
import { createTranslator } from '../i18n/i18n';
import {
  originalLanguageCode,
  originalLanguageName,
  originalLanguageNames,
  originCountryCode,
  originCountryName,
  originCountryNames,
} from './title-origin';

const en = createTranslator('en');
const fr = createTranslator('fr');

describe('the country a title comes from', () => {
  it.each([
    ['DE', 'DE'],
    [' us ', 'US'],
    ['Germany', 'DE'],
    ['United States of America', 'US'],
    ['USA', 'US'],
    ['Côte d’Ivoire', 'CI'],
    ['cote d ivoire', 'CI'],
    ['Soviet Union', 'SU'],
    ['East Germany', 'XG'],
  ])('reads %s as %s', (text, code) => {
    expect(originCountryCode(en, text, 'en')).toBe(code);
  });

  it('reads a name in the reader language', () => {
    expect(originCountryCode(fr, 'Allemagne', 'fr')).toBe('DE');
    expect(originCountryCode(fr, 'États-Unis', 'fr')).toBe('US');
  });

  it('reads nothing in a name no country has', () => {
    expect(originCountryCode(en, 'Atlantis', 'en')).toBeNull();
  });

  it('names a code in the reader language and keeps what names no country', () => {
    expect(originCountryName(fr, 'DE', 'fr')).toBe('Allemagne');
    expect(originCountryName(en, 'Germany', 'en')).toBe('Germany');
    expect(originCountryName(en, 'YU', 'en')).toBe('Yugoslavia');
    expect(originCountryName(en, 'Atlantis', 'en')).toBe('Atlantis');
  });

  it('lists every country by its name, former ones included', () => {
    const names = originCountryNames(fr, 'fr');

    expect(names).toContain('Allemagne');
    expect(names).toContain(fr('content.countrySU'));
    expect(names.indexOf('Allemagne')).toBeLessThan(names.indexOf('France'));
  });
});

describe('the language a title was made in', () => {
  it('names a tag in the reader language', () => {
    expect(originalLanguageName(en, 'ja')).toBe('Japanese');
    expect(originalLanguageName(fr, 'ja')).toBe('Japonais');
  });

  it('reads the TMDB cn as Cantonese and xx as no language', () => {
    expect(originalLanguageName(en, 'cn')).toBe(originalLanguageName(en, 'yue'));
    expect(originalLanguageName(en, 'xx')).toBeNull();
  });

  it.each([
    ['ja', 'ja'],
    ['Japanese', 'ja'],
    [' japanese ', 'ja'],
  ])('reads %s as %s', (text, code) => {
    expect(originalLanguageCode(en, text)).toBe(code);
  });

  it('reads nothing in a name no language has', () => {
    expect(originalLanguageCode(en, 'Klingon')).toBeNull();
  });

  it('offers each language once, without its regional variants', () => {
    const names = originalLanguageNames(en, 'en');

    expect(names).toContain('Japanese');
    expect(names).not.toContain(en('lang.fr-CA'));
    expect(new Set(names).size).toBe(names.length);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { countryName, countryOptions } from './country-name';
import { REGION_NAMES } from '../region-names/region-names.gen';

const LANGUAGES = Object.keys(REGION_NAMES);

function icuName(code: string, language: string): string | undefined {
  return new Intl.DisplayNames([language], { type: 'region' }).of(code);
}

function withoutDisplayNames(): void {
  vi.stubGlobal('Intl', { ...Intl, DisplayNames: undefined });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a country name', () => {
  it('is the name the reader speaks', () => {
    expect(countryName('DE', 'fr')).toBe('Allemagne');
    expect(countryName('DE', 'en')).toBe('Germany');
  });

  it('comes from the table where the engine names no regions', () => {
    withoutDisplayNames();

    expect(countryName('DE', 'fr')).toBe('Allemagne');
  });

  it('is the one Node names, in every language of the table', () => {
    const codes = ['DE', 'US', 'JP', 'BR', 'CI', 'XK'];
    const expected = LANGUAGES.flatMap((language) => codes.map((code) => icuName(code, language)));

    withoutDisplayNames();

    const named = LANGUAGES.flatMap((language) => codes.map((code) => countryName(code, language)));

    expect(named).toEqual(expected);
  });

  it('is read in the nearest language the table holds, else in English', () => {
    withoutDisplayNames();

    expect(countryName('DE', 'fr-CH')).toBe('Allemagne');
    expect(countryName('JP', 'zh-Hant')).toBe('日本');
    expect(countryName('DE', 'it')).toBe('Germany');
  });

  it('names a subdivision the engine cannot', () => {
    expect(countryName('CA-QC', 'fr')).toBe('Québec');
    expect(countryName('CA-QC', 'en')).toBe('Quebec');
  });

  it('is the code itself where nothing names it', () => {
    withoutDisplayNames();

    expect(countryName('Auto', 'fr')).toBe('Auto');
  });
});

describe('the country picker', () => {
  it('lists every country by its name in alphabetical order', () => {
    expect(countryOptions(['US', 'DE', 'FR'], 'fr').map((row) => row.label)).toEqual([
      'Allemagne',
      'États-Unis',
      'France',
    ]);
  });
});

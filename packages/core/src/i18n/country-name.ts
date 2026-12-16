import { matchLocale } from '@kromatv/i18n';
import { REGION_CODES, REGION_NAMES } from '../region-names/region-names.gen';

const TABLE_LANGUAGES = Object.keys(REGION_NAMES);
const TABLE_FALLBACK = 'en';
const TABLES = new Map<string, ReadonlyMap<string, string>>();

function table(language: string): ReadonlyMap<string, string> {
  const known = TABLES.get(language);
  if (known) {
    return known;
  }
  const names = (REGION_NAMES[language] ?? '').split('|');
  const built = new Map(REGION_CODES.split(' ').map((code, index) => [code, names[index] ?? code]));
  TABLES.set(language, built);
  return built;
}

function tableName(code: string, locale: string | undefined): string | undefined {
  const language = matchLocale(TABLE_LANGUAGES, locale ?? TABLE_FALLBACK) ?? TABLE_FALLBACK;
  return table(language).get(code.toUpperCase());
}

function engineName(code: string, locale: string | undefined): string | undefined {
  try {
    const names = new Intl.DisplayNames(locale ? [locale] : [], {
      type: 'region',
      fallback: 'none',
    });
    return names.of(code);
  } catch {
    return undefined;
  }
}

/** A country's name in `locale` for an ISO 3166 code, "Allemagne" for `DE` in
 * French, or for a subdivision the ratings use, "Québec" for `CA-QC`. The
 * engine's `Intl.DisplayNames` first, else KROMA's CLDR table in the nearest
 * interface language (Hermes and Chromium before 81 have no `DisplayNames`),
 * else the code itself. */
export function countryName(code: string, locale?: string): string {
  return engineName(code, locale) ?? tableName(code, locale) ?? code;
}

export interface CountryOption {
  code: string;
  label: string;
}

/** `codes` as picker rows, named for `locale` and sorted by name. */
export function countryOptions(codes: readonly string[], locale?: string): CountryOption[] {
  const rows = codes.map((code) => ({ code, label: countryName(code, locale) }));
  return rows.sort((a, b) => a.label.localeCompare(b.label, locale));
}

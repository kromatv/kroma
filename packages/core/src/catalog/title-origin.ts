import type { MessageKey, Translate } from '@kromatv/i18n';
import { countryName } from '../i18n/country-name';
import { offeredLang } from '../i18n/lang';
import { langName, langOptions } from '../i18n/lang-labels';

const FORMER: Readonly<Record<string, MessageKey>> = {
  SU: 'content.countrySU',
  XC: 'content.countryXC',
  XG: 'content.countryXG',
  YU: 'content.countryYU',
};

const COUNTRIES = [
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR',
  'BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ',
  'EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW',
  'GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY',
  'KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV',
  'MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY',
  'QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG',
  'TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA',
  'ZM ZW SU XC XG YU',
]
  .join(' ')
  .split(' ');

const KNOWN = new Set(COUNTRIES);

const SPELLED: Readonly<Record<string, string>> = {
  'united states of america': 'US',
  usa: 'US',
  uk: 'GB',
  'great britain': 'GB',
  'czech republic': 'CZ',
  'hong kong': 'HK',
  macao: 'MO',
  macau: 'MO',
  'palestinian territory': 'PS',
  myanmar: 'MM',
  'libyan arab jamahiriya': 'LY',
  'syrian arab republic': 'SY',
  'lao people s democratic republic': 'LA',
  macedonia: 'MK',
  swaziland: 'SZ',
  turkey: 'TR',
  'holy see': 'VA',
  'soviet union': 'SU',
  ussr: 'SU',
  czechoslovakia: 'XC',
  'east germany': 'XG',
  'german democratic republic': 'XG',
  yugoslavia: 'YU',
};

const SPOKEN_AS: Readonly<Record<string, string>> = { cn: 'yue' };

const NO_LANGUAGE = 'xx';

function folded(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s.,'’()-]+/g, ' ')
    .trim();
}

const NAMED = new Map<string, ReadonlyMap<string, string>>();

function nameOf(t: Translate, code: string, locale: string | undefined): string {
  const former = FORMER[code];
  return former ? t(former) : countryName(code, locale);
}

function countryNames(t: Translate, locale: string | undefined): ReadonlyMap<string, string> {
  const key = locale ?? '';
  const known = NAMED.get(key);
  if (known) {
    return known;
  }
  const names = new Map(Object.entries(SPELLED));
  for (const code of COUNTRIES) {
    names.set(folded(countryName(code, 'en')), code);
    names.set(folded(nameOf(t, code, locale)), code);
  }
  NAMED.set(key, names);
  return names;
}

/** The ISO 3166 code of a country a person or a `.nfo` file wrote: the code
 * itself, or the country's name in `locale`, in English or as TMDB spells it,
 * whatever its case, accents or punctuation. Four former countries keep the
 * codes TMDB gives them: `SU`, `XC`, `XG` and `YU`. Null when it names none. */
export function originCountryCode(t: Translate, text: string, locale?: string): string | null {
  const code = text.trim().toUpperCase();
  if (KNOWN.has(code)) {
    return code;
  }
  return countryNames(t, locale).get(folded(text)) ?? null;
}

/** The name a title page gives a country it comes from, in `locale`, or the
 * text as written when it names no country. */
export function originCountryName(t: Translate, text: string, locale?: string): string {
  const code = originCountryCode(t, text, locale);
  return code === null ? text : nameOf(t, code, locale);
}

/** Every country a title can come from, named for `locale` and sorted by name. */
export function originCountryNames(t: Translate, locale?: string): string[] {
  const names = COUNTRIES.map((code) => nameOf(t, code, locale));
  return names.sort((a, b) => a.localeCompare(b, locale));
}

/** The name of the language a title was made in, in the reader's language, or
 * null for TMDB's `xx`, which says it has none. TMDB's `cn` is Cantonese. */
export function originalLanguageName(t: Translate, code: string): string | null {
  if (code === NO_LANGUAGE) {
    return null;
  }
  return langName(t, SPOKEN_AS[code] ?? code);
}

/** The tag of the language a person wrote: the tag itself, or the language's
 * name in the reader's language, whatever its case or accents. Null when it
 * names none. */
export function originalLanguageCode(t: Translate, text: string): string | null {
  const offered = offeredLang(text.trim());
  if (offered) {
    return offered;
  }
  const name = folded(text);
  return langOptions(t).find((option) => folded(option.label) === name)?.code ?? null;
}

/** The languages a title can be made in, named in the reader's language and
 * sorted by name for `locale`. */
export function originalLanguageNames(t: Translate, locale?: string): string[] {
  const spoken = langOptions(t, locale).filter((option) => !option.code.includes('-'));
  return spoken.map((option) => option.label);
}

import { LANG_ALIAS, type LangCode, PREF_LANGS } from './lang-table';

export { type LangCode, PREF_LANGS } from './lang-table';

const BASES = new Map<string, string | null>();

function readBase(code: string): string | null {
  const [base] = code.trim().toLowerCase().split(/[-_]/);
  return base ? (LANG_ALIAS[base] ?? base) : null;
}

/**
 * Canonical base for a language code: `"eng"` → `"en"`, `"pt-BR"` → `"pt"`.
 * An unknown three-letter code is returned unchanged rather than truncated -
 * chopping `"swe"` to `"sw"` would claim Swedish is Swahili. Each spelling is
 * worked out once: a browse screen asks for thousands.
 */
export function langBase(code?: string | null): string | null {
  if (!code) {
    return null;
  }
  const known = BASES.get(code);
  if (known !== undefined) {
    return known;
  }
  const base = readBase(code);
  BASES.set(code, base);
  return base;
}

export function matchesLang(pref: string | null | undefined, code?: string | null): boolean {
  const a = langBase(pref);
  return a != null && a === langBase(code);
}

/** "No preference": stored as `null` on the account, but a select needs a
 * value, so the pickers use this sentinel. */
export const LANG_NO_PREF = 'none';

export const LANG_OFF = 'off';

/**
 * The most specific code in {@link PREF_LANGS} a language tag maps onto, or
 * null. Specific first: `fr-CA` is offered so a Quebec preference stays Quebec,
 * `pt-AO` is not so an Angolan track resolves to plain Portuguese.
 */
export function offeredLang(code?: string | null): LangCode | null {
  const base = langBase(code);
  if (base == null) {
    return null;
  }
  const region = langRegion(code);
  const full = region ? `${base}-${region}` : base;
  if (isLangCode(full)) {
    return full;
  }
  return isLangCode(base) ? base : null;
}

const LANG_CODES: ReadonlySet<string> = new Set(PREF_LANGS);

function isLangCode(code: string): code is LangCode {
  return LANG_CODES.has(code);
}

export interface AudioCandidate {
  index: number;
  language?: string | null;
  title?: string | null;
}

/**
 * The dub variant a track's title betrays, as a full language tag, or null.
 * Containers cannot say it any other way - VFF and VFQ both declare
 * `language: fre`. Bare "VF" names no side and stays null.
 */
export function titleLangVariant(title?: string | null): string | null {
  if (!title) {
    return null;
  }
  const t = title.toLowerCase();
  if (/\bvfq\b|\bvq\b|qu[eé]b[eé]c|fr[-_ ]ca\b|canadian french|french canadian/.test(t)) {
    return 'fr-CA';
  }
  if (/\bvff\b|true\s?french|fr[-_ ]fr\b/.test(t)) {
    return 'fr-FR';
  }
  if (/castellano|castilian/.test(t)) {
    return 'es-ES';
  }
  if (/\blatino\b|latin american/.test(t)) {
    return 'es-419';
  }
  if (/bra[sz]il/.test(t)) {
    return 'pt-BR';
  }
  if (/\bpt[-_ ]pt\b|european portuguese/.test(t)) {
    return 'pt-PT';
  }
  return null;
}

export function langRegion(code?: string | null): string | null {
  if (!code) {
    return null;
  }
  const region = code.trim().split(/[-_]/)[1];
  return region ? region.toUpperCase() : null;
}

/**
 * A track's declared language refined by the variant its title betrays
 * (`('fre', 'VFF AC3 5.1')` → `'fr-FR'`). The variant only refines a matching
 * base: an English track titled "VFF" is a mislabel, not a French track.
 */
export function refineTrackLang(language?: string | null, title?: string | null): string | null {
  const base = langBase(language);
  const variant = titleLangVariant(title);
  if (variant && (base == null || langBase(variant) === base)) {
    return variant;
  }
  return base;
}

export interface SubtitleCandidate {
  index: number;
  language?: string | null;
  url?: string | null;
  generated?: boolean;
  title?: string | null;
  forced?: boolean;
  pictures?: number;
}

const variantOf = (track: AudioCandidate): string | null =>
  langRegion(track.language) ?? langRegion(refineTrackLang(track.language, track.title));

/** Index of the audio track matching `pref`, or null (the caller then keeps the
 * file's default). A pref carrying a region ranks the language's tracks: exact
 * variant, then a track naming no variant, then the opposite one. */
export function preferredAudioIndex(
  tracks: readonly AudioCandidate[],
  pref?: string | null,
): number | null {
  if (!pref || pref === LANG_NO_PREF) {
    return null;
  }
  const matches = tracks.filter((track) => matchesLang(pref, track.language));
  const region = langRegion(pref);
  const ranked = region
    ? (matches.find((track) => variantOf(track) === region) ??
      matches.find((track) => variantOf(track) === null))
    : undefined;
  return (ranked ?? matches[0])?.index ?? null;
}

/** Index of the subtitle track to auto-enable for `pref`, or null. Only
 * renderable, non-generated tracks are ever auto-enabled. A full track wins over
 * a forced one, which carries only the lines spoken in another language, then
 * text over the pictures of a disc, which no setting changes. */
export function preferredSubIndex(
  subs: readonly SubtitleCandidate[],
  pref?: string | null,
): number | null {
  if (!pref || pref === LANG_OFF || pref === LANG_NO_PREF) {
    return null;
  }
  const matches = subs.filter(
    (s) => Boolean(s.url) && !s.generated && matchesLang(pref, s.language),
  );
  return bestOf(matches)?.index ?? null;
}

function bestOf(subs: readonly SubtitleCandidate[]): SubtitleCandidate | undefined {
  const full = subs.filter((sub) => !isForced(sub));
  const best = full.length > 0 ? full : subs;
  return best.find((sub) => !sub.pictures) ?? best[0];
}

const FORCED_WORDS: ReadonlySet<string> = new Set([
  'forced',
  'forcé',
  'forcés',
  'forcée',
  'forcées',
]);

function isForced(sub: SubtitleCandidate): boolean {
  if (sub.forced) {
    return true;
  }
  const words = (sub.title ?? '').toLowerCase().split(/[^a-zÀ-ɏ]+/);
  return words.some((w) => FORCED_WORDS.has(w));
}

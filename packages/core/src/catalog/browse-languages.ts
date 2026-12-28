import type { MessageKey, Translate } from '@kromatv/i18n';
import { langBase } from '../i18n/lang';
import { langName, langNameOf } from '../i18n/lang-labels';

/** Which of a title's streams a language filter reads. */
export type LanguageStream = 'audio' | 'subtitles';

/** What a card says a title can be heard and read in. A series also lists
 * what each of its episodes can, in `episodeLanguages`. */
export interface Spoken {
  audioLanguages?: readonly string[];
  subtitleLanguages?: readonly string[];
  episodeLanguages?: readonly Spoken[];
}

export interface LanguageCount {
  code: string;
  count: number;
}

/** The choice that clears a language filter. */
export const ANY_LANGUAGE = '*';

/** What a language filter is called, on each stream. */
export const LANGUAGE_FILTER_LABEL: Record<LanguageStream, MessageKey> = {
  audio: 'browse.audioLanguage',
  subtitles: 'browse.subtitleLanguage',
};

/** The icon of a language filter, on each stream. */
export const LANGUAGE_FILTER_ICON = {
  audio: 'volume',
  subtitles: 'badge-cc',
} as const satisfies Record<LanguageStream, string>;

/** What a language filter reads: the language it is set to, or what it filters
 * while it lets every title through. */
export function languageFilterLabel(
  t: Translate,
  { stream, value }: Pick<LanguageFilterControl, 'stream' | 'value'>,
): string {
  return langName(t, value) ?? t(LANGUAGE_FILTER_LABEL[stream]);
}

/** One language a filter offers, named in the reader's language, with how many
 * titles have it as its note. */
export interface LanguageChoice {
  value: string;
  label: string;
  note: string;
}

/** The language a browse page is narrowed to on each stream, as a code in any
 * spelling. A stream left unset keeps every title. */
export interface LanguageFilter {
  audio?: string;
  subtitles?: string;
}

function listedOn(item: Spoken, stream: LanguageStream): readonly string[] {
  return (stream === 'audio' ? item.audioLanguages : item.subtitleLanguages) ?? [];
}

interface Tally extends LanguageCount {
  last?: Spoken;
}

function tallyOf(tallies: Map<string, Tally>, spelling: string): Tally | null {
  const code = langBase(spelling);
  if (!code) {
    return null;
  }
  const tally = tallies.get(code) ?? { code, count: 0 };
  tallies.set(code, tally).set(spelling, tally);
  return tally;
}

/** One row per language, however the files spelled it (`fre`, `fra` and `fr`
 * count once), with how many titles have it. Most common first, ties broken by
 * code. */
export function collectLanguages(
  items: readonly Spoken[],
  stream: LanguageStream,
): LanguageCount[] {
  const tallies = new Map<string, Tally>();
  for (const item of items) {
    for (const spelling of listedOn(item, stream)) {
      const tally = tallies.get(spelling) ?? tallyOf(tallies, spelling);
      if (tally && tally.last !== item) {
        tally.last = item;
        tally.count += 1;
      }
    }
  }
  return [...new Set(tallies.values())]
    .map(({ code, count }) => ({ code, count }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
}

/** The languages of one stream, as {@link collectLanguages} counts them. */
export interface StreamLanguages {
  stream: LanguageStream;
  languages: LanguageCount[];
}

/** A language filter over one stream: the languages it offers, and the one the
 * page is narrowed to. */
export interface LanguageFilterControl extends StreamLanguages {
  value: string | undefined;
  onValueChange: (code: string | undefined) => void;
}

const STREAMS: readonly LanguageStream[] = ['audio', 'subtitles'];

/** Audio, then subtitles, each with the languages the titles carry on it. A
 * stream no title names a language on is left out, so it gets no filter. */
export function languagesByStream(items: readonly Spoken[]): StreamLanguages[] {
  return STREAMS.map((stream) => ({ stream, languages: collectLanguages(items, stream) })).filter(
    (row) => row.languages.length > 0,
  );
}

/** Whether any file of the title has a `stream` track in `code`, in any
 * spelling of it. */
export function hasLanguage(item: Spoken, stream: LanguageStream, code: string): boolean {
  const want = langBase(code);
  return want !== null && listedOn(item, stream).some((listed) => langBase(listed) === want);
}

function hasEvery(item: Spoken, filter: LanguageFilter): boolean {
  return (
    (!filter.audio || hasLanguage(item, 'audio', filter.audio)) &&
    (!filter.subtitles || hasLanguage(item, 'subtitles', filter.subtitles))
  );
}

/** Whether the title has every language `filter` asks for. With both streams
 * set, a series that lists its episodes needs one episode that has both. */
export function matchesLanguages(item: Spoken, filter: LanguageFilter): boolean {
  const episodes = filter.audio && filter.subtitles ? item.episodeLanguages : undefined;
  return episodes ? episodes.some((episode) => hasEvery(episode, filter)) : hasEvery(item, filter);
}

/** The languages a filter offers, in the order `languages` lists them. */
export function languageChoices(
  t: Translate,
  languages: readonly LanguageCount[],
): LanguageChoice[] {
  return languages.map(({ code, count }) => ({
    value: code,
    label: langNameOf(t, code),
    note: String(count),
  }));
}

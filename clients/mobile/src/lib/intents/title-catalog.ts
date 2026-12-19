import type { TitleTarget } from '@kromatv/app';
import { hashString } from '@kromatv/core';
import type { AppIntentEntity } from 'expo-app-intents';

/** The catalog Siri, Shortcuts and Spotlight read the library's titles from;
 *  the Swift `TitleCatalog.kind` names the same one. */
export const TITLE_CATALOG = 'title';

/** What a title is called in the catalog's line under its name, per kind. */
export interface KindNames {
  movie: string;
  show: string;
}

/** A film or a show as a library list carries it. */
export interface ListedTitle {
  id: string;
  title: string;
  year: number | null;
  metadata?: {
    title: string | null;
    originalTitle?: string | null;
    posterUrl?: string | null;
    overview?: string | null;
  } | null;
}

/** The record field the Swift `TitleCatalog.posterKey` reads a title's poster
 *  file name from. */
export const POSTER_KEY = 'poster';

/** The record field the Swift `TitleCatalog.summaryKey` reads the summary a
 *  Spotlight result shows from. */
export const SUMMARY_KEY = 'summary';

const SUMMARY_LENGTH = 300;

const shownTitle = ({ title, metadata }: ListedTitle) => metadata?.title ?? title;

function otherNames(entry: ListedTitle): string[] {
  const shown = shownTitle(entry);
  const names = [entry.title, entry.metadata?.originalTitle].filter(
    (name): name is string => !!name && name !== shown,
  );
  return [...new Set(names)];
}

/** The name a title's poster is kept under on the device: a new picture is a
 *  new file. Null for a title with no artwork of its own. */
export function posterFile(type: TitleTarget['type'], entry: ListedTitle): string | null {
  const art = entry.metadata?.posterUrl;
  if (!art) {
    return null;
  }
  return `${type}-${entry.id.replaceAll(/[^\w-]/g, '_')}-${hashString(art).toString(36)}`;
}

/** A title's summary as Spotlight shows it: cut after the last whole word
 *  that fits, null for a title without one. */
export function spotlightSummary(entry: ListedTitle): string | null {
  const text = entry.metadata?.overview?.trim();
  if (!text) {
    return null;
  }
  if (text.length <= SUMMARY_LENGTH) {
    return text;
  }
  const cut = text.slice(0, SUMMARY_LENGTH);
  const end = cut.lastIndexOf(' ');
  return `${(end > 0 ? cut.slice(0, end) : cut).trimEnd()}…`;
}

function details(type: TitleTarget['type'], entry: ListedTitle): Record<string, string> | null {
  const fields: [string, string | null][] = [
    [POSTER_KEY, posterFile(type, entry)],
    [SUMMARY_KEY, spotlightSummary(entry)],
  ];
  const kept = fields.filter((field): field is [string, string] => field[1] !== null);
  return kept.length > 0 ? Object.fromEntries(kept) : null;
}

function entity(type: TitleTarget['type'], entry: ListedTitle, kind: string): AppIntentEntity {
  const metadata = details(type, entry);
  return {
    id: `${type}:${entry.id}`,
    title: shownTitle(entry),
    subtitle: entry.year === null ? kind : `${kind} · ${entry.year}`,
    synonyms: otherNames(entry),
    ...(metadata ? { metadata } : null),
  };
}

/** Every film and show of the library, as the system names and finds them. */
export function titleEntities(
  movies: readonly ListedTitle[],
  shows: readonly ListedTitle[],
  kinds: KindNames,
): AppIntentEntity[] {
  return [
    ...movies.map((movie) => entity('movie', movie, kinds.movie)),
    ...shows.map((show) => entity('show', show, kinds.show)),
  ].filter(({ title }) => title.trim() !== '');
}

/** The catalog once both lists have arrived, or null while one is still on its
 *  way, so a cold start never publishes half a library. */
export function loadedCatalog(
  movies: readonly ListedTitle[] | undefined,
  shows: readonly ListedTitle[] | undefined,
  kinds: KindNames,
): AppIntentEntity[] | null {
  if (!movies || !shows) {
    return null;
  }
  return titleEntities(movies, shows, kinds);
}

/** The title a catalog id stands for, or null for an id this app never wrote. */
export function titleTarget(entityId: string): TitleTarget | null {
  const [type, id] = entityId.split(/:(.+)/);
  if ((type === 'movie' || type === 'show') && id) {
    return { type, id };
  }
  return null;
}

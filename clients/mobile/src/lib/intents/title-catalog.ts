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
  } | null;
}

/** The record field the Swift `TitleCatalog.posterKey` reads a title's poster
 *  file name from. */
export const POSTER_KEY = 'poster';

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

function entity(type: TitleTarget['type'], entry: ListedTitle, kind: string): AppIntentEntity {
  const poster = posterFile(type, entry);
  return {
    id: `${type}:${entry.id}`,
    title: shownTitle(entry),
    subtitle: entry.year === null ? kind : `${kind} · ${entry.year}`,
    synonyms: otherNames(entry),
    ...(poster ? { metadata: { [POSTER_KEY]: poster } } : null),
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

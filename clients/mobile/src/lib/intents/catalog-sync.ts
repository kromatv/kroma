import type { AppIntentEntity } from 'expo-app-intents';
import {
  type KindNames,
  type ListedTitle,
  loadedCatalog,
  posterFile,
  TITLE_CATALOG,
} from './title-catalog';

const POSTER_WIDTH = 120;

/** Resolves a title's stored artwork to the URL it downloads from, drawn at `width`. */
export type ArtworkUrl = (url: string | null | undefined, width: number) => string | null;

/** What the system is handed for the library: the titles it names, and every
 *  poster they show by the file it is kept under, with the URL it comes from. */
export interface SystemCatalog {
  entities: AppIntentEntity[];
  posters: Record<string, string>;
}

/** The calls that hand a catalog to the system. */
export interface CatalogSystem {
  publish: (kind: string, entities: AppIntentEntity[]) => Promise<void>;
  keepPosters: (posters: Record<string, string>) => Promise<number>;
  reindex: (kind: string) => Promise<void>;
}

/** The catalog of a signed-out app: no titles, no posters kept. */
export const EMPTY_CATALOG: SystemCatalog = { entities: [], posters: {} };

function postersOf(
  type: 'movie' | 'show',
  entries: readonly ListedTitle[],
  artwork: ArtworkUrl,
): [string, string][] {
  return entries.flatMap((entry) => {
    const file = posterFile(type, entry);
    const url = file && artwork(entry.metadata?.posterUrl, POSTER_WIDTH);
    return file && url ? [[file, url]] : [];
  });
}

/** The library's catalog once both lists have arrived, or null while one is
 *  still on its way. */
export function systemCatalog(
  movies: readonly ListedTitle[] | undefined,
  shows: readonly ListedTitle[] | undefined,
  sources: { kinds: KindNames; artwork: ArtworkUrl },
): SystemCatalog | null {
  const entities = loadedCatalog(movies, shows, sources.kinds);
  if (!entities || !movies || !shows) {
    return null;
  }
  const posters = [
    ...postersOf('movie', movies, sources.artwork),
    ...postersOf('show', shows, sources.artwork),
  ];
  return { entities, posters: Object.fromEntries(posters) };
}

/** Publishes the titles, then keeps their posters on the device; Spotlight
 *  indexes the titles again once a poster it lacked has arrived. */
export async function syncCatalog(catalog: SystemCatalog, system: CatalogSystem): Promise<void> {
  await system.publish(TITLE_CATALOG, catalog.entities);
  const added = await system.keepPosters(catalog.posters);
  if (added > 0) {
    await system.reindex(TITLE_CATALOG);
  }
}

/** Runs each task once the one before it has settled, so a sign-out never lands
 *  under a sync still under way. */
export function serially(): (task: () => Promise<void>) => void {
  let last = Promise.resolve();
  return (task) => {
    last = last.then(task).catch(() => undefined);
  };
}

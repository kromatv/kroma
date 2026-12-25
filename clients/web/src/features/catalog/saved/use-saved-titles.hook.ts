import type { DiscoverEntry } from '@kromatv/client/discovery';
import { useQueries } from '@tanstack/react-query';
import type { SavedTitle, SavedTitles } from '#web/features/catalog/saved/saved-titles';
import type { MovieCardView, ShowView } from '#web/shared/lib/connection/api';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import { TMDB_PREFIX } from '#web/shared/lib/catalog/saved-title-id';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

function tmdbIdOf(id: string): number | null {
  const tmdbId = Number(id.slice(TMDB_PREFIX.length));
  return id.startsWith(TMDB_PREFIX) && !Number.isNaN(tmdbId) ? tmdbId : null;
}

const fetchDiscoverEntry = (tmdbId: number, { client }: WebRuntime): Promise<DiscoverEntry> =>
  client.discovery.detail('movie', tmdbId).catch(() => client.discovery.detail('tv', tmdbId));

function useDiscoverEntries(tmdbIds: readonly number[]) {
  const webRuntime = useWebRuntime();

  const queries = useQueries({
    queries: tmdbIds.map((tmdbId) => ({
      queryKey: ['discover', 'entry', tmdbId] as const,
      queryFn: () => fetchDiscoverEntry(tmdbId, webRuntime),
      retry: 1,
    })),
  });
  const entries: DiscoverEntry[] = [];
  let loading = false;
  for (const query of queries) {
    if (query.isLoading) {
      loading = true;
    } else if (query.data) {
      entries.push(query.data);
    }
  }
  return { entries, loading };
}

const owned = (title: MovieCardView | ShowView) => ({
  key: title.id,
  title: title.title,
  year: title.year ?? null,
  rating: title.metadata?.rating ?? null,
  backdrop: title.backdrop,
  available: true,
});

function fromDiscover(entry: DiscoverEntry): SavedTitle {
  return {
    key: `${TMDB_PREFIX}${entry.tmdbId}`,
    kind: entry.kind,
    title: entry.title,
    year: entry.year,
    rating: entry.rating,
    backdrop: entry.backdropUrl,
    available: entry.inLibrary,
    source: { from: 'discover', entry },
  };
}

interface Known {
  movieById: ReadonlyMap<string, MovieCardView>;
  showById: ReadonlyMap<string, ShowView>;
  entries: readonly DiscoverEntry[];
}

function savedTitle(id: string, { movieById, showById, entries }: Known): SavedTitle | null {
  const tmdbId = tmdbIdOf(id);
  const entry = entries.find((found) => found.tmdbId === tmdbId);
  const movie = movieById.get(id);
  const show = showById.get(id);
  if (entry) {
    return fromDiscover(entry);
  }
  if (movie) {
    return { ...owned(movie), kind: 'movie', source: { from: 'movie', movie } };
  }
  return show ? { ...owned(show), kind: 'show', source: { from: 'show', show } } : null;
}

/**
 * Resolves the ids of a saved list into renderable titles, in the order the
 * server gave them: newest saved first. `settled` turns true once every `tmdb:`
 * id has answered, so a caller only shows an empty state when the list really
 * is empty.
 */
export function useSavedTitles(
  ids: readonly string[],
  ready: boolean,
  movieById: Known['movieById'],
  showById: Known['showById'],
): SavedTitles {
  const tmdbIds = ids.flatMap((id) => tmdbIdOf(id) ?? []);
  const { entries, loading } = useDiscoverEntries(tmdbIds);
  const titles = ids.flatMap((id) => savedTitle(id, { movieById, showById, entries }) ?? []);
  return { titles, settled: ready && !loading };
}

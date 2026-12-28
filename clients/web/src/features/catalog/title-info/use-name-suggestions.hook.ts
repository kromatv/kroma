import type { TmdbPerson, TmdbStudio } from '@kromatv/client/media';
import { eachGenre } from '@kromatv/core';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useDebouncedValue } from '@kromatv/core/react';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const PAUSE_MS = 250;
const SHORTEST = 2;
const KEPT_MS = 5 * 60 * 1000;

const NOBODY: readonly TmdbPerson[] = [];
const NO_STUDIO: readonly TmdbStudio[] = [];

function useAsked(query: string) {
  const asked = useDebouncedValue(query.trim(), PAUSE_MS);
  return { asked, enabled: asked.length >= SHORTEST };
}

/** The people TMDB offers for `query` once the typing pauses, and whether an
 * answer is on its way. Nothing for fewer than two letters. */
export function usePeopleSearch(query: string) {
  const { client } = useAuth();
  const { asked, enabled } = useAsked(query);
  const found = useQuery({
    queryKey: ['tmdb-people', asked],
    queryFn: () => client.media.titleEdits.people(asked),
    enabled,
    staleTime: KEPT_MS,
  });
  return { people: enabled ? (found.data?.results ?? NOBODY) : NOBODY, loading: found.isFetching };
}

/** The studios TMDB offers for `query`, as `usePeopleSearch` does for people. */
export function useStudioSearch(query: string) {
  const { client } = useAuth();
  const { asked, enabled } = useAsked(query);
  const found = useQuery({
    queryKey: ['tmdb-studios', asked],
    queryFn: () => client.media.titleEdits.studios(asked),
    enabled,
    staleTime: KEPT_MS,
  });
  return {
    studios: enabled ? (found.data?.results ?? NO_STUDIO) : NO_STUDIO,
    loading: found.isFetching,
  };
}

type Carried = Readonly<{ metadata?: Readonly<{ tags?: readonly string[] | null }> | null }>;

type Counted = Readonly<{ name: string; count: number }>;

function useLibraryTitles() {
  const runtime = useWebRuntime();
  const movies = useQuery(runtime.queries.catalogQueries.moviesView()).data;
  const shows = useQuery(runtime.queries.catalogQueries.showsView()).data;
  return [...(movies ?? []), ...(shows ?? [])];
}

const tagsOf = (title: Carried): readonly string[] => title.metadata?.tags ?? [];

const byUse = (a: Counted, b: Counted) => b.count - a.count || a.name.localeCompare(b.name);

type Tell = (key: string, name: string) => void;

function namesByUse(tellEach: (tell: Tell) => void): string[] {
  const counts = new Map<string, Counted>();
  tellEach((key, name) => {
    const seen = counts.get(key) ?? { name, count: 0 };
    counts.set(key, { name: seen.name, count: seen.count + 1 });
  });
  return [...counts.values()].sort(byUse).map(({ name }) => name);
}

/** Every genre the library's films and series carry, the most used first, as
 * the library spells it: that is what a title is written with. */
export function useLibraryGenres(): readonly string[] {
  const titles = useLibraryTitles();
  return namesByUse((tell) => {
    for (const { metadata } of titles) {
      eachGenre(metadata, (slug, name) => tell(slug, name.trim() || slug));
    }
  });
}

/** Every tag the library's films and series carry, the most used first, each
 * once whatever its case. */
export function useLibraryTags(): readonly string[] {
  const titles = useLibraryTitles();
  return namesByUse((tell) => {
    for (const name of titles.flatMap(tagsOf)) {
      tell(name.toLowerCase(), name);
    }
  });
}

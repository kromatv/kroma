import type { BandPage } from '@kromatv/client/media';
import type { SortMode } from '@kromatv/core';
import { useQuery } from '@tanstack/react-query';
import { browseSort, validateBrowseSearch } from '#web/features/catalog/browse/browse-search';
import { placeBands } from '#web/features/catalog/browse/browse-bands';
import { HomeSectionView } from '#web/features/catalog/home/home-sections.component';
import { SpotlightInset } from '#web/features/catalog/home/spotlight-band.component';
import type { GridInsert } from '#web/features/catalog/use-grid-breaks.hook';
import { isAuthed } from '#web/shared/lib/connection/api';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

/** Days since the epoch where the viewer is, so what a page picks turns at
 * their midnight rather than at the server's. */
export function viewerDay(now = Date.now()): number {
  return Math.floor((now - new Date(now).getTimezoneOffset() * MINUTE_MS) / DAY_MS);
}

/** The read of the sections `page` lays across its grid in `sort` order today. */
function bandsQuery(runtime: WebRuntime, page: BandPage, sort: SortMode) {
  return runtime.queries.userQueries.bands(page, { sort, day: viewerDay() });
}

/** Reads the titles of `page` before it opens and works out what it shows of
 * them, and reads its sections when the server has any. */
export async function loadBrowse(
  runtime: WebRuntime,
  page: BandPage,
  search: Record<string, unknown>,
): Promise<void> {
  if (!isAuthed()) {
    return;
  }
  const { queryClient, queries } = runtime;
  const { moviesView, showsView, libraries } = queries.catalogQueries;
  const asked = validateBrowseSearch(search);
  const bands = bandsQuery(runtime, page, browseSort(asked));
  const named = queryClient.query({ ...libraries(), staleTime: 'static' }).catch(() => []);
  const ahead = import('#web/features/catalog/browse/browse-ahead');
  await Promise.all([
    page === 'movies'
      ? queryClient
          .query({ ...moviesView(), staleTime: 'static' })
          .then(async (films) => (await ahead).drawFilms(films, await named, asked))
      : queryClient
          .query({ ...showsView(), staleTime: 'static' })
          .then(async (shows) => (await ahead).drawShows(shows, await named, asked)),
    queryClient.query(bands).catch(() => null),
  ]);
}

/** What the grid of `page` lays across it for the columns it has: the sections
 * the server picked, each kept to the titles of `view` and placed among them. */
export function useBrowseBands(
  page: BandPage,
  view: readonly { id: string }[],
  sort: SortMode,
): (columns: number) => GridInsert[] {
  const { data: sections } = useQuery(bandsQuery(useWebRuntime(), page, sort));
  const order = view.map(({ id }) => id);
  return (columns: number) =>
    placeBands({ sections: sections ?? [], order, columns, sort }).map(({ row, section }) => ({
      key: section.id,
      row,
      node: (
        <SpotlightInset>
          <HomeSectionView section={section} />
        </SpotlightInset>
      ),
    }));
}

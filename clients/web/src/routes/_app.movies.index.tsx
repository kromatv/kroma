import { useT } from '@kromatv/ui';
import { Box } from '@kromatv/ui/kit';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { BrowseTitle } from '#web/features/catalog/browse/browse-title.component';
import { BrowseScreen } from '#web/features/catalog/browse/browse-screen.component';
import { browseSort, validateBrowseSearch } from '#web/features/catalog/browse/browse-search';
import { MovieGrid } from '#web/features/catalog/catalog-grid.component';
import { bandsQuery } from '#web/features/catalog/browse/use-browse-bands.hook';
import { isAuthed } from '#web/shared/lib/connection/api';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

import { PageFrame, SkeletonRow } from '#web/shared/ui';

export const Route = createFileRoute('/_app/movies/')({
  validateSearch: validateBrowseSearch,
  loader: async ({ context: { runtime: webRuntime, queryClient }, location }) => {
    if (!isAuthed()) {
      return;
    }
    await Promise.all([
      queryClient.ensureQueryData(webRuntime.queries.catalogQueries.moviesView()),
      queryClient
        .query(bandsQuery(webRuntime, 'movies', browseSort(validateBrowseSearch(location.search))))
        .catch(() => null),
    ]);
  },
  pendingComponent: MoviesPending,
  component: MoviesPage,
});

function MoviesPending() {
  const t = useT();
  return (
    <PageFrame>
      <BrowseTitle>{t('nav.films')}</BrowseTitle>
      <Box mt={24}>
        <SkeletonRow count={14} />
      </Box>
    </PageFrame>
  );
}

function MoviesPage() {
  const webRuntime = useWebRuntime();

  const t = useT();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: movies } = useSuspenseQuery(webRuntime.queries.catalogQueries.moviesView());

  return (
    <BrowseScreen
      page="movies"
      heading={t('nav.films')}
      items={movies}
      countKey="browse.count.movies"
      emptyIcon="movie"
      emptyTitle={t('content.filmsEmpty')}
      search={search}
      onSearch={(next, opts) =>
        navigate({ search: (p) => ({ ...p, ...next }), resetScroll: opts?.resetScroll })
      }
      renderGrid={(view, inserts) => <MovieGrid movies={view} inserts={inserts} />}
    />
  );
}

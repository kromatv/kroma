import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { BrowsePending } from '#web/features/catalog/browse/browse-pending.component';
import { BrowseScreen } from '#web/features/catalog/browse/browse-screen.component';
import { validateBrowseSearch } from '#web/features/catalog/browse/browse-search';
import { filmShelves } from '#web/features/catalog/browse/browse-shelves';
import { filmsIn } from '#web/features/catalog/browse/browse-views';
import { loadBrowse } from '#web/features/catalog/browse/use-browse-bands.hook';
import { MovieGrid } from '#web/features/catalog/catalog-grid.component';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

export const Route = createFileRoute('/_app/movies/')({
  validateSearch: validateBrowseSearch,
  loader: ({ context, location }) => loadBrowse(context.runtime, 'movies', location.search),
  pendingComponent: () => <BrowsePending page="movies" />,
  component: MoviesPage,
});

function MoviesPage() {
  const { catalogQueries } = useWebRuntime().queries;
  const { data: movies } = useSuspenseQuery(catalogQueries.moviesView());
  const navigate = Route.useNavigate();
  return (
    <BrowseScreen
      page="movies"
      items={movies}
      viewOf={filmsIn}
      shelvesIn={filmShelves}
      search={Route.useSearch()}
      onSearch={(next, opts) =>
        navigate({ search: (held) => ({ ...held, ...next }), resetScroll: opts?.resetScroll })
      }
      renderGrid={(view, inserts) => <MovieGrid movies={view} inserts={inserts} />}
    />
  );
}

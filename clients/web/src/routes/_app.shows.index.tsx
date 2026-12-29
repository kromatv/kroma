import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { BrowsePending } from '#web/features/catalog/browse/browse-pending.component';
import { BrowseScreen } from '#web/features/catalog/browse/browse-screen.component';
import { validateBrowseSearch } from '#web/features/catalog/browse/browse-search';
import { showShelves } from '#web/features/catalog/browse/browse-shelves';
import { showsIn } from '#web/features/catalog/browse/browse-views';
import { loadBrowse } from '#web/features/catalog/browse/use-browse-bands.hook';
import { ShowGrid } from '#web/features/catalog/catalog-grid.component';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

export const Route = createFileRoute('/_app/shows/')({
  validateSearch: validateBrowseSearch,
  loader: ({ context, location }) => loadBrowse(context.runtime, 'shows', location.search),
  pendingComponent: () => <BrowsePending page="shows" />,
  component: ShowsPage,
});

function ShowsPage() {
  const { catalogQueries } = useWebRuntime().queries;
  const { data: shows } = useSuspenseQuery(catalogQueries.showsView());
  const navigate = Route.useNavigate();
  return (
    <BrowseScreen
      page="shows"
      items={shows}
      viewOf={showsIn}
      shelvesIn={showShelves}
      search={Route.useSearch()}
      onSearch={(next, opts) =>
        navigate({ search: (held) => ({ ...held, ...next }), resetScroll: opts?.resetScroll })
      }
      renderGrid={(view, inserts) => <ShowGrid shows={view} inserts={inserts} />}
    />
  );
}

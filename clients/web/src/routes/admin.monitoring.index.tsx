import { LibraryHubScreen, type LibrarySearch, LibrarySearchParams } from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/monitoring/')({
  validateSearch: (raw: Record<string, unknown>) => LibrarySearchParams.parse(raw),
  component: LibraryPage,
});

function LibraryPage() {
  const { tab = 'titles', view = 'all' } = Route.useSearch();
  const navigate = Route.useNavigate();
  const go = (next: LibrarySearch) =>
    navigate({
      search: {
        tab: next.tab === 'titles' ? undefined : next.tab,
        view: next.view === 'all' ? undefined : next.view,
      },
      replace: true,
    });
  return <LibraryHubScreen search={{ tab, view }} onSearch={(next) => void go(next)} />;
}

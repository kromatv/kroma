import {
  LibraryHubScreen,
  libraryParamsOf,
  LibrarySearchParams,
  librarySearchOf,
} from '@kromatv/admin';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/admin/monitoring/')({
  validateSearch: (raw: Record<string, unknown>) => LibrarySearchParams.parse(raw),
  component: LibraryPage,
});

function LibraryPage() {
  const search = librarySearchOf(Route.useSearch());
  const navigate = Route.useNavigate();
  return (
    <LibraryHubScreen
      search={search}
      onSearch={(next) => void navigate({ search: libraryParamsOf(next), replace: true })}
    />
  );
}

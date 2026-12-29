import { createFileRoute } from '@tanstack/react-router';
import { validateDiscoverSearch } from '#web/features/requests/discover-search';
import { trendingAhead } from '#web/features/requests/pages-ahead';
import { SearchPage } from '#web/features/requests/search.component';

export const Route = createFileRoute('/_app/search')({
  validateSearch: validateDiscoverSearch,
  loader: ({ context }) => trendingAhead(context.runtime),
  component: () => {
    const { q, type, scope = 'all' } = Route.useSearch();
    const navigate = Route.useNavigate();
    return (
      <SearchPage
        query={q}
        type={type}
        scope={scope}
        setQuery={(q) => navigate({ search: (p) => ({ ...p, q }), replace: true })}
        setType={(type) => navigate({ search: (p) => ({ ...p, type }), replace: true })}
        setScope={(next) =>
          navigate({
            search: (p) => ({ ...p, scope: next === 'all' ? undefined : next }),
            replace: true,
          })
        }
      />
    );
  },
});

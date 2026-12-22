import { type DiscoverDetail, TmdbKind } from '@kromatv/client/discovery';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { DiscoverPage } from '#web/features/catalog/detail/discover-page.component';
import { isAuthed } from '#web/shared/lib/connection/api';
import { DetailSkeleton } from '#web/shared/ui';

export const Route = createFileRoute('/_app/discover/$type/$tmdbId')({
  loader: async ({ params, context: { runtime, queryClient } }) => {
    if (!isAuthed()) {
      throw redirect({ to: '/' });
    }
    const kind = TmdbKind.safeParse(params.type);
    if (!kind.success) {
      throw redirect({ to: '/search', search: { q: '', type: 'all' } });
    }
    const detail = runtime.queries.discoverQueries.detail(kind.data, Number(params.tmdbId));
    openInLibrary(await queryClient.query({ ...detail, staleTime: 'static' }));
  },
  pendingComponent: DetailSkeleton,
  component: DiscoverRoute,
});

function openInLibrary({ localId, kind }: DiscoverDetail) {
  if (localId) {
    const to = kind === 'show' ? '/shows/$id' : '/movies/$id';
    throw redirect({ to, params: { id: localId } });
  }
}

function DiscoverRoute() {
  const { type, tmdbId } = Route.useParams();
  return <DiscoverPage kind={TmdbKind.parse(type)} tmdbId={Number(tmdbId)} />;
}

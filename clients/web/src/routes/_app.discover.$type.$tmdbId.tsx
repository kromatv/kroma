import { useT } from '@kromatv/ui';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { TitleDetail } from '#web/features/catalog/detail/title-detail.component';
import { WatchTogether } from '#web/features/together/watch-together.component';
import { isAuthed } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';
import { buildTitleView } from '#web/shared/lib/catalog/title-view';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { DetailSkeleton } from '#web/shared/ui';

export const Route = createFileRoute('/_app/discover/$type/$tmdbId')({
  loader: async ({ params, context: { runtime: webRuntime, queryClient } }) => {
    if (!isAuthed()) {
      throw redirect({ to: '/' });
    }
    if (params.type !== 'tv' && params.type !== 'movie') {
      throw redirect({ to: '/search', search: { q: '', type: 'all' } });
    }
    const kind = params.type;
    const detail = await queryClient.ensureQueryData(
      webRuntime.queries.discoverQueries.detail(kind, Number(params.tmdbId)),
    );
    // Owned (fully OR partially) → the canonical local fiche, which overlays the
    // season gaps itself. Only not-owned titles render on the discover route.
    if (detail.localId) {
      throw redirect({
        to: detail.kind === 'show' ? '/shows/$id' : '/movies/$id',
        params: { id: detail.localId },
      });
    }
  },
  pendingComponent: DetailSkeleton,
  component: DiscoverRoute,
});

function DiscoverRoute() {
  const webRuntime = useWebRuntime();

  const t = useT();
  const { client, user } = useAuth();
  const { type, tmdbId } = Route.useParams();
  const kind = type as 'movie' | 'tv';
  const { data: detail } = useSuspenseQuery(
    webRuntime.queries.discoverQueries.detail(kind, Number(tmdbId)),
  );
  const view = buildTitleView(client, t, user, { source: 'discover', detail });
  return <TitleDetail key={detail.tmdbId} initial={view} together={WatchTogether} />;
}

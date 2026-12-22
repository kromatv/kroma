import { WatchTogether } from '@kromatv/app';
import type { TmdbKind } from '@kromatv/client/discovery';
import { useSuspenseQuery } from '@tanstack/react-query';
import { TitleDetail } from '#web/features/catalog/detail/title-detail.component';
import { useTitleViewer } from '#web/features/catalog/detail/title-viewer.hook';
import { buildTitleView } from '#web/shared/lib/catalog/title-view';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** The page of a title known to TMDB and not in the library. */
export function DiscoverPage({ kind, tmdbId }: Readonly<{ kind: TmdbKind; tmdbId: number }>) {
  const { discoverQueries } = useWebRuntime().queries;
  const viewer = useTitleViewer();
  const { data: detail } = useSuspenseQuery(discoverQueries.detail(kind, tmdbId));
  const view = buildTitleView(viewer, { source: 'discover', detail });
  return <TitleDetail key={detail.tmdbId} initial={view} together={WatchTogether} />;
}

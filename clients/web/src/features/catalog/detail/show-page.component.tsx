import { WatchTogether } from '@kromatv/app';
import type { ShowId } from '@kromatv/client/media';
import { useFlag } from '@kromatv/core/react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { SeriesScreen } from '#web/features/catalog/detail/pages/series-screen.component';
import { type AheadOfPlay, TitleDetail } from '#web/features/catalog/detail/title-detail.component';
import { useTitleViewer } from '#web/features/catalog/detail/title-viewer.hook';
import { buildTitleView } from '#web/shared/lib/catalog/title-view';
import { useCatalogLiveRefresh } from '#web/shared/lib/events/use-live-refresh.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** The page of the show `id`, open on `season`, kept up to date while the
 *  server changes it. */
export function ShowPage({
  id,
  season,
  ahead,
}: Readonly<{ id: ShowId; season?: number; ahead?: AheadOfPlay }>) {
  const { catalogQueries } = useWebRuntime().queries;
  const viewer = useTitleViewer();
  const fresh = useFlag('newTitlePages');
  useCatalogLiveRefresh('show', id);
  const { data: bundle } = useSuspenseQuery(catalogQueries.showBundle(id));
  const view = buildTitleView(viewer, { source: 'show', ...bundle });
  const page = { initial: view, season, together: WatchTogether, ahead };
  const { show } = bundle.detail;
  if (fresh && view.playable) {
    return <SeriesScreen key={show.id} {...page} similar={bundle.similarShows} />;
  }
  return <TitleDetail key={show.id} {...page} />;
}

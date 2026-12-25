import { WatchTogether } from '@kromatv/app';
import type { ItemId } from '@kromatv/client/media';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { type AheadOfPlay, TitleDetail } from '#web/features/catalog/detail/title-detail.component';
import { useTitleViewer } from '#web/features/catalog/detail/title-viewer.hook';
import { buildTitleView, movieSimilarTargets } from '#web/shared/lib/catalog/title-view';
import { useCatalogLiveRefresh } from '#web/shared/lib/events/use-live-refresh.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const SIMILAR_COUNT = 12;

/** The page of the film `id`, kept up to date while the server changes it. */
export function MoviePage({ id, ahead }: Readonly<{ id: ItemId; ahead?: AheadOfPlay }>) {
  const { catalogQueries } = useWebRuntime().queries;
  const viewer = useTitleViewer();
  useCatalogLiveRefresh('item', id);
  const { data: item } = useSuspenseQuery(catalogQueries.item(id));
  const { data: similar } = useQuery(catalogQueries.similar(id));
  const view = buildTitleView(viewer, { source: 'movie', item, similar: [], discover: null });
  return (
    <TitleDetail
      key={item.id}
      initial={view}
      similar={
        similar && movieSimilarTargets(viewer.client, viewer.t, similar.slice(0, SIMILAR_COUNT))
      }
      together={WatchTogether}
      ahead={ahead}
    />
  );
}

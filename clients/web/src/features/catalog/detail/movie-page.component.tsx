import { WatchTogether } from '@kromatv/app';
import type { ItemId, MediaCard } from '@kromatv/client/media';
import { useFlag } from '@kromatv/core/react';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { FilmScreen } from '#web/features/catalog/detail/pages/film-screen.component';
import { type AheadOfPlay, TitleDetail } from '#web/features/catalog/detail/title-detail.component';
import { useTitleViewer } from '#web/features/catalog/detail/title-viewer.hook';
import { buildTitleView, movieSimilarTargets } from '#web/shared/lib/catalog/title-view';
import { useCatalogLiveRefresh } from '#web/shared/lib/events/use-live-refresh.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const SIMILAR_COUNT = 12;
const NONE: readonly MediaCard[] = [];

/** The page of the film `id`, kept up to date while the server changes it. */
export function MoviePage({ id, ahead }: Readonly<{ id: ItemId; ahead?: AheadOfPlay }>) {
  const { catalogQueries } = useWebRuntime().queries;
  const viewer = useTitleViewer();
  const fresh = useFlag('newTitlePages');
  useCatalogLiveRefresh('item', id);
  const { data: item } = useSuspenseQuery(catalogQueries.item(id));
  const { data: similar } = useQuery(catalogQueries.similar(id));
  const view = buildTitleView(viewer, { source: 'movie', item, similar: [], discover: null });
  const alike = similar?.slice(0, SIMILAR_COUNT);
  const page = { initial: view, together: WatchTogether, ahead };
  if (fresh) {
    return <FilmScreen key={item.id} {...page} similar={alike ?? NONE} />;
  }
  return (
    <TitleDetail
      key={item.id}
      {...page}
      similar={alike && movieSimilarTargets(viewer.client, viewer.t, alike)}
    />
  );
}

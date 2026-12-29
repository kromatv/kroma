import type { ItemId } from '@kromatv/client/media';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useItemOrKept } from '#mobile/lib/offline/kept-title.hook';
import { useClient } from '#mobile/lib/session';
import { useWatchedMark } from '#mobile/lib/watched.hook';

function useLeftAt(id: ItemId) {
  const { playback } = useClient().query;
  const queryClient = useQueryClient();
  return useQuery({
    ...playback.itemProgress(id),
    staleTime: 15_000,
    placeholderData: () =>
      queryClient.getQueryData(playback.progress().queryKey)?.find(({ itemId }) => itemId === id),
  });
}

/** All that the page of a film or an episode reads, asked at once: `media` is
 *  the one to draw, which the phone may have kept, and `listed` the same when it
 *  is one of the server's. `isAwaited` while the server is asked for its files,
 *  its tracks and its cast. */
export function useItemPage(id: ItemId) {
  const client = useClient();
  const lookup = useQuery(client.query.media.item(id));
  const { title: media, isAwaited } = useItemOrKept(id, lookup);
  const progress = useLeftAt(id);
  const similar = useQuery({ ...client.query.media.similar(id), staleTime: 10 * 60_000 });
  const mark = useWatchedMark(id);
  return {
    lookup,
    media,
    listed: isAwaited ? media : lookup.data,
    isAwaited,
    progress: progress.data,
    similar: similar.data ?? [],
    mark,
  };
}

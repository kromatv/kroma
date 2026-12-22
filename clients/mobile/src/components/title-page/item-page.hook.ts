import type { ItemId } from '@kromatv/client/media';
import { useQuery } from '@tanstack/react-query';
import { useItemOrKept } from '#mobile/lib/offline/kept-title.hook';
import { useClient } from '#mobile/lib/session';
import { useWatchedMark } from '#mobile/lib/watched.hook';

/** All that the page of a film or an episode reads, asked at once: `listed` is
 *  the title as the server lists it, `media` the one to draw, which the phone
 *  may have kept. */
export function useItemPage(id: ItemId) {
  const client = useClient();
  const lookup = useQuery(client.query.media.item(id));
  const media = useItemOrKept(id, lookup);
  const progress = useQuery({ ...client.query.playback.itemProgress(id), staleTime: 15_000 });
  const similar = useQuery({ ...client.query.media.similar(id), staleTime: 10 * 60_000 });
  const mark = useWatchedMark(id);
  return {
    lookup,
    media,
    listed: lookup.data,
    progress: progress.data,
    similar: similar.data ?? [],
    mark,
  };
}

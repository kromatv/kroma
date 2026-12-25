import type { ItemId, ProgressEntry } from '@kromatv/client/media';
import { useQuery } from '@tanstack/react-query';
import { useClient } from '#mobile/lib/session';

const LIST_STALE_MS = 30_000;

/** Where the viewer left a title: the server's list of positions, or what this
 *  phone played since it was read. */
export function useLeftAt(id: ItemId): ProgressEntry | undefined {
  const { playback } = useClient().query;
  const listed = useQuery({
    ...playback.progress(),
    staleTime: LIST_STALE_MS,
    select: (entries) => entries.find(({ itemId }) => itemId === id),
  });
  const played = useQuery({ ...playback.itemProgress(id), enabled: false });
  const newest = played.dataUpdatedAt > listed.dataUpdatedAt ? played.data : listed.data;
  return newest ?? undefined;
}

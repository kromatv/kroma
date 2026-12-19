import { ItemId, type SubjectId } from '@kromatv/client/media';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useClient } from './session';

/** Whether the viewer watched the title or marked it so, and the press that
 *  flips it. Marking also takes it out of Continue watching, so both lists are
 *  asked again once the server took it. */
export function useWatchedMark(id: SubjectId): { watched: boolean; toggle: () => void } {
  const client = useClient();
  const queryClient = useQueryClient();
  const list = client.query.playback.watched();
  const resume = client.query.playback.continueWatching();
  const watched =
    useQuery({ ...list, select: (ids) => ids.some((seen) => seen === id) }).data ?? false;
  const change = useMutation({
    mutationFn: () => {
      const item = ItemId.parse(id);
      return watched ? client.playback.unmarkWatched(item) : client.playback.markWatched(item);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: list.queryKey }),
        queryClient.invalidateQueries({ queryKey: resume.queryKey }),
      ]),
  });
  return { watched, toggle: () => change.mutate() };
}

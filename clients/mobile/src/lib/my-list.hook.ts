import type { SubjectId } from '@kromatv/client/media';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useClient } from './session';

/** Whether the title is on the viewer's list, and the press that adds it or
 *  takes it off. */
export function useMyList(id: SubjectId): { inList: boolean; toggle: () => void } {
  const client = useClient();
  const queryClient = useQueryClient();
  const list = client.query.playback.myList();
  const inList = useQuery({ ...list, select: (ids) => ids.includes(id) }).data ?? false;
  const change = useMutation({
    mutationFn: () => (inList ? client.playback.removeFromList(id) : client.playback.addToList(id)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: list.queryKey }),
  });
  return { inList, toggle: () => change.mutate() };
}

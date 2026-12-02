import type { SubjectId } from '@kromatv/client/media';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HOME_LAYOUTS } from './home-sections';
import { useClient } from './session';

/** Whether the viewer turned this title down, and the press that says so or
 *  takes it back. The home is asked again once the server took it. */
export function useNotInterested(id: SubjectId): { refused: boolean; toggle: () => void } {
  const client = useClient();
  const queryClient = useQueryClient();
  const list = client.query.playback.notInterested();
  const home = client.query.media.homeCards({ layouts: HOME_LAYOUTS });
  const refused = (useQuery(list).data ?? []).includes(id);
  const change = useMutation({
    mutationFn: () =>
      refused ? client.playback.unmarkNotInterested(id) : client.playback.markNotInterested(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: home.queryKey }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: list.queryKey }),
  });
  return { refused, toggle: () => change.mutate() };
}

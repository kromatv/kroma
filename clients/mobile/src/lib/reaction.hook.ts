import type { SubjectId } from '@kromatv/client/media';
import type { Reaction } from '@kromatv/client/playback';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HOME_LAYOUTS } from './home-sections';
import { useClient } from './session';

/** What the viewer said of this title, and the choice that replaces it, or
 *  takes it back when it is null. The choice shows at once; the home is asked
 *  again once the server took it. */
export function useReaction(id: SubjectId): {
  reaction: Reaction | null;
  choose: (next: Reaction | null) => void;
} {
  const client = useClient();
  const queryClient = useQueryClient();
  const list = client.query.playback.reactions();
  const home = client.query.media.homeCards({ layouts: HOME_LAYOUTS });
  const held =
    useQuery({ ...list, select: (said) => said.find((entry) => entry.id === id)?.reaction }).data ??
    null;
  const change = useMutation({
    mutationFn: (next: Reaction | null) =>
      next ? client.playback.react(id, next) : client.playback.unreact(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: home.queryKey }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: list.queryKey }),
  });
  return {
    reaction: change.isPending ? change.variables : held,
    choose: (next) => change.mutate(next),
  };
}

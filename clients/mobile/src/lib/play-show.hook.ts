import type { ShowId } from '@kromatv/client/media';
import { useQueryClient } from '@tanstack/react-query';
import { usePlay } from '#mobile/lib/play.hook';
import { useClient } from '#mobile/lib/session';

/** Plays the episode the viewer is at in a show. Resolves to whether there was
 *  one to play. */
export function usePlayShow(): (id: ShowId) => Promise<boolean> {
  const client = useClient();
  const queryClient = useQueryClient();
  const { play } = usePlay();
  return async (id) => {
    const next = await queryClient.query(client.query.playback.upNext(id)).catch(() => null);
    if (next) {
      await play(next.item.id);
    }
    return Boolean(next);
  };
}

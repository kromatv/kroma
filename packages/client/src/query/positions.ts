import type { QueryClient } from '@tanstack/react-query';
import { readsKey } from './query';

const MOVED_READS = ['itemProgress', 'progress', 'continueWatching', 'upNext', 'watched'];

/** Asks the server at `baseUrl` again for every read that changes once it has
 *  taken a position. */
export async function refreshPositions(queryClient: QueryClient, baseUrl: string): Promise<void> {
  await Promise.all(
    MOVED_READS.map((read) =>
      queryClient.invalidateQueries({ queryKey: readsKey(baseUrl, 'playback', read) }),
    ),
  );
}

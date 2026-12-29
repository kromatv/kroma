import type { ItemId, ProgressEntry } from '@kromatv/client/media';
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { useClient } from '#mobile/lib/session';
import { openingPosition } from './opening-position';
import { useProgressQueue } from './progress';

interface Opening {
  /** The title comes from the server, which plays it to somebody who is signed in. */
  isStreamed: boolean;
}

/** Where the player of a title opens, read once each time it is opened. Pending
 *  for as long as `openingPosition` looks for it, and while a streamed title
 *  has a sign-in under way. */
export function useOpeningPosition(
  itemId: ItemId,
  { isStreamed }: Opening,
): UseQueryResult<ProgressEntry | null> {
  const client = useClient();
  const queryClient = useQueryClient();
  const { held } = useProgressQueue();
  return useQuery({
    queryKey: ['openingPosition', itemId],
    queryFn: async () => {
      const signingIn = isStreamed ? client.session.exchangeUnderway() : undefined;
      const [position] = await Promise.all([
        openingPosition({ client, queryClient, held }, itemId),
        signingIn,
      ]);
      return position;
    },
    networkMode: 'always',
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
}

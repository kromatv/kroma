import type { ItemId, ProgressEntry } from '@kromatv/client/media';
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { useClient } from '#mobile/lib/session';
import { openingPosition } from './opening-position';
import { useProgressQueue } from './progress';

/** Where the player of a title opens, read once each time it is opened. Pending
 *  for as long as `openingPosition` looks for it. */
export function useOpeningPosition(itemId: ItemId): UseQueryResult<ProgressEntry | null> {
  const client = useClient();
  const queryClient = useQueryClient();
  const { held } = useProgressQueue();
  return useQuery({
    queryKey: ['openingPosition', itemId],
    queryFn: () => openingPosition({ client, queryClient, held }, itemId),
    networkMode: 'always',
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
}

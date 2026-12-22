import type { RequestId } from '@kromatv/client/requests';
import { useAdminHost } from '@kromatv/module-sdk';
import { skipToken, useQuery } from '@tanstack/react-query';

const FRESH_MS = 60_000;

/** The request's title as TMDB lists it. It shares the request page's query
 *  key, so the page's header card and this module read it once. */
export function useRequestLedger(id: RequestId) {
  const { client } = useAdminHost();
  return useQuery({
    queryKey: ['admin', 'requests', id, 'ledger'],
    queryFn: () => client.requests.ledger(id),
    staleTime: FRESH_MS,
  });
}

/** One season's episodes. Nothing is read until a season is open: a long show
 *  costs one TMDB call per season looked at. */
export function useSeasonLedger(id: RequestId, season: number | null) {
  const { client } = useAdminHost();
  return useQuery({
    queryKey: ['admin', 'requests', id, 'ledger', season],
    queryFn: season === null ? skipToken : () => client.requests.seasonLedger(id, season),
    staleTime: FRESH_MS,
  });
}

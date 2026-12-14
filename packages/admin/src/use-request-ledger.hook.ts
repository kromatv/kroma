import type { RequestId } from '@kromatv/client/requests';
import { useAdminHost } from '@kromatv/module-sdk';
import { useQuery } from '@tanstack/react-query';

/** A request's TMDB ledger for the page's header card: the artwork, the
 *  synopsis and the catalog entry the library already holds. It shares the
 *  acquisition module's query key, so the two read it once. */
export function useRequestLedger({ id, enabled }: { id: RequestId; enabled: boolean }) {
  const { client } = useAdminHost();
  return useQuery({
    queryKey: ['admin', 'requests', id, 'ledger'],
    queryFn: () => client.requests.ledger(id),
    enabled,
    staleTime: 60_000,
  });
}

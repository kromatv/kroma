import type { KromaClient } from '@kromatv/client';
import { queryOptions } from '@tanstack/react-query';

/** One cache entry for the module list, so the remote loader, the host and the
 *  nav read a single response per boot. */
export const modulesQuery = (client: Pick<KromaClient, 'modules'>) =>
  queryOptions({
    queryKey: ['modules'],
    queryFn: () => client.modules.list(),
    staleTime: 60_000,
  });

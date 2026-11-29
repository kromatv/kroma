import { DiscoverType } from '@kromatv/client/discovery';
import { z } from 'zod';

/** Which part of a search's answers the page shows: both, the titles the
 * library holds, or the ones it could request. */
export const SearchScope = z.enum(['all', 'library', 'discover']);
export type SearchScope = z.infer<typeof SearchScope>;

const DiscoverSearch = z.object({
  q: z.string().catch(''),
  type: DiscoverType.catch('all'),
  scope: SearchScope.exclude(['all']).optional().catch(undefined),
});
export type DiscoverSearch = z.infer<typeof DiscoverSearch>;

export function validateDiscoverSearch(s: Record<string, unknown>): DiscoverSearch {
  return DiscoverSearch.parse(s);
}

import { z } from 'zod';
import { SAVED_KINDS, SAVED_SORTS, SAVED_TABS } from './saved-titles';

/** The saved page's url. What the page shows by default is dropped like a value
 *  it does not know, so the bare url and a first visit are the same. */
export const SavedSearch = z.object({
  tab: z.enum(SAVED_TABS).exclude(['toWatch']).optional().catch(undefined),
  sort: z.enum(SAVED_SORTS).exclude(['recent']).optional().catch(undefined),
  kind: z.enum(SAVED_KINDS).exclude(['all']).optional().catch(undefined),
  unavailable: z
    .literal([true, 'true'])
    .transform(() => true)
    .optional()
    .catch(undefined),
});

import { z } from 'zod';
import { LibraryState } from '#admin/shared/monitoring/monitoring-index-model';

/** Every tab of the library page, in the order it shows them. */
export const LIBRARY_TABS = ['titles', 'upgrades', 'upcoming', 'requests'] as const;

/** A tab of the library page. */
export type LibraryTab = (typeof LIBRARY_TABS)[number];

/** The tab and the title view a library page shows. */
export interface LibrarySearch {
  tab: LibraryTab;
  view: LibraryState;
}

/** The library page's address parameters: an unknown tab is dropped, an
 *  unknown view falls back to every title. */
export const LibrarySearchParams = z.object({
  tab: z.enum(LIBRARY_TABS).optional().catch(undefined),
  view: LibraryState.optional(),
});

/** The tab and view a link to the library page opens on, every title when it
 *  names none. */
export function librarySearchOf(params: unknown): LibrarySearch {
  const { tab = 'titles', view = 'all' } = LibrarySearchParams.parse(params);
  return { tab, view };
}

/** The address parameters of `search`, leaving out the tab and the view the
 *  page opens on when it names none. */
export function libraryParamsOf(search: LibrarySearch): z.infer<typeof LibrarySearchParams> {
  return {
    tab: search.tab === 'titles' ? undefined : search.tab,
    view: search.view === 'all' ? undefined : search.view,
  };
}

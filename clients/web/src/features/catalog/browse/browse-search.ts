import { LibraryId } from '@kromatv/client/media';
import { SORT_MODES, type SortMode } from '@kromatv/core';
import { z } from 'zod';

const MAX_GENRE_LENGTH = 64;
const MAX_LIBRARY_LENGTH = 128;

const LanguageParam = z
  .string()
  .regex(/^[a-z]{2,8}$/)
  .optional()
  .catch(undefined);

const BrowseSearchParams = z
  .object({
    sort: z.enum(SORT_MODES).optional().catch(undefined),
    library: LibraryId.max(MAX_LIBRARY_LENGTH).optional().catch(undefined),
    genre: z.string().nonempty().max(MAX_GENRE_LENGTH).optional().catch(undefined),
    audio: LanguageParam,
    subtitles: LanguageParam,
  })
  .catch({});

export type BrowseSearch = z.infer<typeof BrowseSearchParams>;

/** Moves the url's search to `next` over what it holds. `resetScroll: false`
 * marks a rail jump: the page lands on the letter itself, so the router must
 * not scroll back to the top. */
export type MoveSearch = (next: BrowseSearch, opts?: { resetScroll?: boolean }) => void;

/** A browse page's search, without anything unrecognized, so a hand-typed url
 * can never put the page into an unknown state. */
export const validateBrowseSearch = (raw: Record<string, unknown>): BrowseSearch =>
  BrowseSearchParams.parse(raw);

/** The order the page is in: the url's, or most recently added first. */
export function browseSort(search: BrowseSearch): SortMode {
  return search.sort ?? 'added';
}

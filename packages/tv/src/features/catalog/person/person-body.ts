import type { GridCard } from '#tv/features/catalog/home/poster-grid.component';

/** What a person screen shows under its header: nothing while it waits, a note
 *  when nobody holds a title of theirs, or the titles, entered by the library's
 *  first one when it has any and else by the provider's. */
export type PersonBody = 'waiting' | 'none' | 'library' | 'elsewhere';

/** The body for the library's cards and the provider's cards answered so far.
 *  An empty library waits for the provider before it says there is nothing. */
export function personBody(cards: GridCard[] | null, elsewhere: GridCard[] | null): PersonBody {
  if (cards === null) {
    return 'waiting';
  }
  if (cards.length > 0) {
    return 'library';
  }
  if (elsewhere === null) {
    return 'waiting';
  }
  return elsewhere.length > 0 ? 'elsewhere' : 'none';
}

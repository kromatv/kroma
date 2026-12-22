import type { Sortable } from '@kromatv/core';

const MOST = 6;

/** A title with the artwork that stands behind a browse page's heading. */
export type Featurable = Pick<Sortable, 'title' | 'metadata'> & { backdrop: string | null };

const ratingOf = ({ metadata }: Featurable) => metadata?.rating ?? -1;

/** The titles whose artwork a browse page goes through: the best rated of
 * those that have one, the best first. */
export function featuredTitles<T extends Featurable>(titles: readonly T[]): T[] {
  return titles
    .filter(({ backdrop }) => backdrop)
    .sort((a, b) => ratingOf(b) - ratingOf(a))
    .slice(0, MOST);
}

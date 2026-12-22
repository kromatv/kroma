// Ordering and filtering for the interactive-search results. Pure, because
// "why is this release above that one" is the question the admin is actually
// asking of the table.

import type { ScoredReleaseView } from '@kromatv/client/requests';
import { unitTag } from './unit-tag';

export const RELEASE_SORTS = ['score', 'size', 'seeders', 'date'] as const;
export type ReleaseSort = (typeof RELEASE_SORTS)[number];

export function releaseSortOf(column: string): ReleaseSort | null {
  return RELEASE_SORTS.find((one) => one === column) ?? null;
}

// A rejected release has no score, so it sorts last whatever the column: it is
// shown for the reason, not for its rank.
function rank(r: ScoredReleaseView, sort: ReleaseSort): number {
  switch (sort) {
    case 'score':
      return r.score ?? Number.NEGATIVE_INFINITY;
    case 'size':
      return r.sizeBytes ?? 0;
    case 'seeders':
      return r.seeders ?? 0;
    case 'date':
      return r.publishedAt ? Date.parse(r.publishedAt) || 0 : 0;
  }
}

export function sortReleases(
  releases: readonly ScoredReleaseView[],
  sort: ReleaseSort,
): ScoredReleaseView[] {
  return [...releases].sort((a, b) => {
    const rejected = Number(a.score == null) - Number(b.score == null);
    if (rejected !== 0) {
      return rejected;
    }
    return rank(b, sort) - rank(a, sort);
  });
}

/** `S03E07` / `S03` for a pack / null for a movie: what this release would satisfy. */
export function targetLabel({ target, season, episodes }: ScoredReleaseView): string | null {
  if (target === 'movie') {
    return null;
  }
  return unitTag(season ?? 0, target === 'season' ? null : (episodes?.[0] ?? 0));
}

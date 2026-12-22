import type { SearchScope } from '#web/features/requests/discover-search';
import type { DiscoverSearchState } from '#web/features/requests/use-discover-search.hook';

export type SearchAnswers = Pick<DiscoverSearchState, 'local' | 'people' | 'discover'>;

export function foundNothing({ local, discover, people }: Readonly<SearchAnswers>): boolean {
  return local.length === 0 && discover.length === 0 && people.length === 0;
}

/** The part of `answers` that `scope` lets through. */
export function within(answers: Readonly<SearchAnswers>, scope: SearchScope): SearchAnswers {
  if (scope === 'library') {
    return { ...answers, discover: [] };
  }
  if (scope === 'discover') {
    return { ...answers, local: [], people: [] };
  }
  return answers;
}

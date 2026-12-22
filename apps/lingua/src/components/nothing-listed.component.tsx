import { Button } from '@kromatv/ui/kit/atoms/button';
import { EmptyState } from '@kromatv/ui/kit/molecules/empty-state';

/** What a list says when its search matches nothing, when its filter lists nothing, and to show all of it again. */
export interface ListWords {
  noMatch: string;
  empty: string;
  showAll: string;
}

/** Stands for a filtered list that lists nothing: whether `query` or the filter emptied it, and the way back to all of it. */
export function NothingListed({
  query,
  words,
  onShowAll,
}: Readonly<{ query: string; words: ListWords; onShowAll: () => void }>) {
  const searched = query.trim() !== '';
  return (
    <EmptyState.Root size="sm" icon={searched ? 'search' : 'circle-check'}>
      <EmptyState.Title>{searched ? words.noMatch : words.empty}</EmptyState.Title>
      <EmptyState.Actions>
        <Button variant="ghost" size="sm" label={words.showAll} onPress={onShowAll} />
      </EmptyState.Actions>
    </EmptyState.Root>
  );
}

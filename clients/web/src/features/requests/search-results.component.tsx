import { StepFailure } from '@kromatv/admin';
import type { SearchHit } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box, Button, EmptyState } from '@kromatv/ui/kit';
import { DiscoverCard } from '#web/features/requests/discover-card.component';
import type { SearchScope } from '#web/features/requests/discover-search';
import { NoTitles } from '#web/features/requests/no-titles.component';
import { LibraryHit } from '#web/features/requests/search/library-hit.component';
import { PeopleBand } from '#web/features/requests/search/people-band.component';
import {
  foundNothing,
  type SearchAnswers,
  within,
} from '#web/features/requests/search/search-answers';
import { TitleBand } from '#web/features/requests/search/title-band.component';
import type { DiscoverSearchState } from '#web/features/requests/use-discover-search.hook';
import { SkeletonRow } from '#web/shared/ui';

const hitKey = (hit: SearchHit) => `${hit.type}-${hit.type === 'show' ? hit.show.id : hit.item.id}`;

function Answers({ people, local, discover }: Readonly<SearchAnswers>) {
  return (
    <Box mt={28}>
      <PeopleBand people={people} />
      <TitleBand title="discover.sectionLibrary" found={local}>
        {(hit, width) => <LibraryHit key={hitKey(hit)} hit={hit} width={width} />}
      </TitleBand>
      <TitleBand title="discover.sectionDiscover" found={discover}>
        {(entry, width) => (
          <DiscoverCard key={`${entry.kind}-${entry.tmdbId}`} entry={entry} width={width} />
        )}
      </TitleBand>
    </Box>
  );
}

interface SearchResultsProps {
  state: DiscoverSearchState;
  scope: SearchScope;
  onScopeChange: (next: SearchScope) => void;
}

function OtherPart({ state, scope, onScopeChange }: Readonly<SearchResultsProps>) {
  const t = useT();
  const inLibrary = scope === 'library';
  const label = inLibrary
    ? t('discover.showDiscover', { count: state.discover.length })
    : t('discover.showLibrary');
  return (
    <EmptyState.Root icon="mood-empty">
      <EmptyState.Title>
        {t(inLibrary ? 'discover.libraryEmpty' : 'discover.discoverEmpty')}
      </EmptyState.Title>
      <EmptyState.Actions>
        <Button
          variant="glass"
          size="sm"
          label={label}
          onPress={() => onScopeChange(inLibrary ? 'discover' : 'library')}
        />
      </EmptyState.Actions>
    </EmptyState.Root>
  );
}

function FailedSearch({ answers }: Readonly<{ answers: SearchAnswers }>) {
  const t = useT();
  return (
    <Box mt={28}>
      <StepFailure error={t('requests.searchFailed')} detail={t('error.serverBody')} />
      <Answers {...answers} />
    </Box>
  );
}

/** What a search found, in the part `scope` names, or the way to the other part when that
 * one holds nothing. Someone who may not request has the library alone, whatever the scope.
 * A search that failed says so above what it still found. */
export function SearchResults(props: Readonly<SearchResultsProps>) {
  const { state, scope } = props;
  const answers = within(state, state.canDiscover ? scope : 'all');
  if (state.loading || (state.discovering && foundNothing(answers))) {
    return (
      <Box mt={32}>
        <SkeletonRow count={10} />
      </Box>
    );
  }
  if (state.failed) {
    return <FailedSearch answers={answers} />;
  }
  if (foundNothing(state)) {
    return <NoTitles title="discover.noResults" hint="discover.noResultsHint" />;
  }
  return foundNothing(answers) ? <OtherPart {...props} /> : <Answers {...answers} />;
}

import type { ScoredReleaseView } from '@kromatv/client/requests';
import { useT } from '@kromatv/module-sdk';
import { Box, Callout, Skeleton } from '@kromatv/ui/kit';
import { ReleaseList } from './release-list.component';
import type { ReleaseView } from './use-release-view.hook';
import type { SearchState } from './use-search-runner.hook';

const PLACEHOLDERS = ['a', 'b', 'c', 'd'] as const;

interface SearchResultsProps {
  state: SearchState;
  view: ReleaseView;
  canGrab: boolean;
  onGrab: (release: ScoredReleaseView) => void;
}

export function SearchResults({ state, ...list }: Readonly<SearchResultsProps>) {
  return (
    <Box gap={16} pb={8}>
      {state.error ? (
        <Callout.Root tone="danger">
          <Callout.Title>{state.error}</Callout.Title>
        </Callout.Root>
      ) : null}
      {state.grabbed ? <Grabbed grabbed={state.grabbed} /> : null}
      {state.busy ? (
        <Box gap={8}>
          {PLACEHOLDERS.map((key) => (
            <Skeleton key={key} h={92} radius="lg" />
          ))}
        </Box>
      ) : (
        <Releases state={state} {...list} />
      )}
    </Box>
  );
}

function Grabbed({ grabbed }: Readonly<{ grabbed: NonNullable<SearchState['grabbed']> }>) {
  const t = useT();
  return (
    <Callout.Root tone={grabbed.error ? 'danger' : 'success'}>
      <Callout.Title>
        {grabbed.error ? grabbed.title : `${t('requests.grabbed')} ${grabbed.title}`}
      </Callout.Title>
    </Callout.Root>
  );
}

function Releases({ state, view, canGrab, onGrab }: Readonly<SearchResultsProps>) {
  return state.view ? (
    <ReleaseList
      key={`${view.tab}:${view.sort}`}
      tab={view.tab}
      rows={view.rows}
      counts={view.counts}
      indexers={state.view.indexers}
      canGrab={canGrab}
      busy={state.grabbing}
      onGrab={onGrab}
    />
  ) : null;
}

import type { ScoredReleaseView } from '@kromatv/client/requests';
import { useT } from '@kromatv/module-sdk';
import { Dialog, IconButton, Row, Text } from '@kromatv/ui/kit';
import { IndexerReportStrip } from './indexer-report';
import { ReleaseSortSelect } from './release-sort-select.component';
import { ReleaseTabs } from './release-tabs.component';
import { SearchResults } from './search-results.component';
import { NO_RELEASES, useReleaseView } from './use-release-view.hook';
import type { SearchState } from './use-search-runner.hook';

interface SearchResultsDialogProps {
  state: SearchState;
  canGrab: boolean;
  onGrab: (release: ScoredReleaseView) => void;
  onClose: () => void;
  /** What is being searched, « Severance · S01E03 », named in the title. */
  subject?: string;
}

const isOpen = ({ busy, view, error }: SearchState): boolean =>
  busy || view !== null || error !== null;

export function SearchResultsDialog(props: Readonly<SearchResultsDialogProps>) {
  const { state, onClose, subject } = props;
  const t = useT();
  const heading = subject ? t('acq.searchFor', { subject }) : t('requests.interactiveSearch');
  const view = useReleaseView(state.view?.releases ?? NO_RELEASES);
  const answer = state.busy ? null : state.view;
  return (
    <Dialog.Root open={isOpen(state)} onClose={onClose} width="2xl" fullHeight title={heading}>
      <Dialog.Header>
        <Row between align="center" gap={16}>
          <Text variant="title" accessibilityRole="header" lines={1} flex minW={0}>
            {heading}
          </Text>
          <IconButton control="sm" icon="x" label={t('common.close')} onPress={onClose} />
        </Row>
        {answer ? (
          <Row wrap between gapX={16} gapY={10} align="center" mt={4}>
            <ReleaseTabs view={view} />
            <Row wrap gap={12} align="center" shrink={1} minW={0}>
              <IndexerReportStrip indexers={answer.indexers} />
              <ReleaseSortSelect view={view} />
            </Row>
          </Row>
        ) : null}
      </Dialog.Header>
      <Dialog.Panel>
        <SearchResults state={state} view={view} canGrab={props.canGrab} onGrab={props.onGrab} />
      </Dialog.Panel>
    </Dialog.Root>
  );
}

import { useT } from '@kromatv/module-sdk';
import { Box, EmptyState, ListRow } from '@kromatv/ui/kit';
import { HistoryRow } from './history-row.component';
import { Pages } from './pages.component';
import { removalGroups } from './removal-text';
import { usePages } from './use-pages.hook';
import { useLiveRemovals } from './use-live-removals.hook';

const PER_PAGE = 25;

/** What was removed, the newest first, and the way to put it back. */
export function HistoryView() {
  const t = useT();
  const pages = usePages(removalGroups(useLiveRemovals()), PER_PAGE);
  if (pages.shown.length === 0) {
    return (
      <EmptyState.Root icon="history">
        <EmptyState.Title>{t('cleanup.historyNone')}</EmptyState.Title>
      </EmptyState.Root>
    );
  }
  return (
    <Box gap={16}>
      <ListRow.Group>
        {pages.shown.map((group) => (
          <HistoryRow key={group.key} group={group} />
        ))}
      </ListRow.Group>
      <Pages pages={pages} label={t('cleanup.tab.history')} />
    </Box>
  );
}

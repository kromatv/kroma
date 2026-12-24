import type { AdminUser, PlayEntry, PlaysPage } from '@kromatv/client/admin';
import type { AdminLibrary } from '@kromatv/client/library';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Pagination, Row, useBreakpoint } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { CapGate } from '#admin/shared/page/cap-gate.component';
import { ConsoleHeader } from '#admin/shared/console/console-header.component';
import { HISTORY_COLUMNS, ITEM_HISTORY_COLUMNS } from '#admin/features/history/history-columns';
import { HistoryFilters } from '#admin/features/history/history-filters.component';
import {
  HISTORY_PAGE,
  type HistorySearch,
  historyOrderedBy,
  historyRequest,
  historySort,
} from '#admin/features/history/history-query';
import { HistoryList } from '#admin/features/history/history-list.component';
import { HistoryTable } from '#admin/features/history/history-table.component';
import { ReadFailed } from '#admin/shared/page/read-failed.component';

const PLAYS_POLL_MS = 30000;
const FILTER_POLL_MS = 60000;
const NO_PLAYS: PlaysPage = { plays: [], total: 0 };
const NO_LIBRARIES: readonly AdminLibrary[] = [];
const NO_USERS: readonly AdminUser[] = [];

interface HistoryScreenProps {
  search: HistorySearch;
  onSearchChange: (next: HistorySearch) => void;
}

/** Every play on the server, filtered and ordered by `search`. */
export function HistoryScreen(props: Readonly<HistoryScreenProps>) {
  return (
    <CapGate cap="users.manage">
      <HistoryPageInner {...props} />
    </CapGate>
  );
}

function titleOf(plays: readonly PlayEntry[]): string | null {
  const first = plays[0];
  if (!first) {
    return null;
  }
  return first.showTitle ?? first.title;
}

function usePlays(search: HistorySearch) {
  const { client } = useAdminHost();
  const request = useMemo(() => historyRequest(search), [search]);
  return usePoll(['admin', 'plays', request], () => client.admin.plays(request), PLAYS_POLL_MS);
}

function useFilterChoices() {
  const { client } = useAdminHost();
  const { data: users } = usePoll(['admin', 'users'], () => client.admin.users(), FILTER_POLL_MS);
  const { data: libraries } = usePoll(
    ['admin', 'libraries'],
    () => client.library.list(),
    FILTER_POLL_MS,
  );
  return { users: users?.users ?? NO_USERS, libraries: libraries?.libraries ?? NO_LIBRARIES };
}

interface HistoryHeaderProps extends HistoryScreenProps {
  page: PlaysPage;
}

function HistoryHeader({ search, page, onSearchChange }: Readonly<HistoryHeaderProps>) {
  const t = useT();
  const choices = useFilterChoices();
  const oneTitle = search.item !== undefined;
  const named = oneTitle ? titleOf(page.plays) : null;
  const count = t(oneTitle ? 'admin.plays' : 'admin.historyMatching', { count: page.total });
  return (
    <ConsoleHeader
      title={named ?? t('admin.historyScreen')}
      suffix={count}
      subtitle={oneTitle ? undefined : t('admin.historyScreenSub')}
      aside={
        <HistoryFilters
          search={search}
          libraries={choices.libraries}
          users={choices.users}
          pinnedTitle={named}
          onSearchChange={onSearchChange}
        />
      }
    />
  );
}

function HistoryPager({ search, page, onSearchChange }: Readonly<HistoryHeaderProps>) {
  const t = useT();
  const pageCount = Math.ceil(page.total / HISTORY_PAGE);
  if (pageCount <= 1) {
    return null;
  }
  return (
    <Row justify="flex-end" mt={14}>
      <Pagination.Root
        page={search.page ?? 1}
        pageCount={pageCount}
        onPageChange={(next) => onSearchChange({ ...search, page: next })}
        label={t('admin.historyScreen')}
      />
    </Row>
  );
}

function HistoryPageInner({ search, onSearchChange }: Readonly<HistoryScreenProps>) {
  const poll = usePlays(search);
  const page = poll.data ?? NO_PLAYS;
  const oneTitle = search.item !== undefined;
  const Plays = useBreakpoint() === 'base' ? HistoryList : HistoryTable;
  return (
    <>
      <HistoryHeader search={search} page={page} onSearchChange={onSearchChange} />
      <Box mt={24} gap={16}>
        {poll.failed ? <ReadFailed error={poll.error} /> : null}
        <Plays
          columns={oneTitle ? ITEM_HISTORY_COLUMNS : HISTORY_COLUMNS}
          plays={page.plays}
          sort={historySort(search)}
          onSortChange={(next) => onSearchChange(historyOrderedBy(search, next))}
          emptyKey={oneTitle ? 'admin.itemHistoryEmpty' : 'admin.noHistory'}
          loaded={poll.data !== null}
        />
      </Box>
      <HistoryPager search={search} page={page} onSearchChange={onSearchChange} />
    </>
  );
}

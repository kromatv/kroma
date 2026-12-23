import type { TopUser } from '@kromatv/client/admin';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { EmptyState, Grid, Pagination, Row, Section } from '@kromatv/ui/kit';
import { useState } from 'react';
import {
  daysOf,
  FilterSelect,
  useChoice,
  useRangeOptions,
  WATCH_RANGES,
} from '#admin/features/dashboard/dashboard-filters';
import { firstRead, Polled } from '#admin/shared/page/poll-status.component';
import { TopViewerCard } from '#admin/features/dashboard/dashboard-top-viewer-card.component';

const CARDS_PER_PAGE = 6;
const POLL_MS = 30000;

export function TopViewersSection() {
  const t = useT();
  const { client } = useAdminHost();
  const range = useChoice(useRangeOptions(WATCH_RANGES), '7d');
  const poll = usePoll(
    ['admin', 'topUsers', range.value],
    () => client.admin.topUsers(daysOf(range.value)),
    POLL_MS,
  );

  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.topUsers')}</Section.Title>
        <Section.Actions>
          <FilterSelect label={t('admin.topUsers')} choice={range} />
        </Section.Actions>
      </Section.Header>
      <Polled poll={firstRead(poll)} rows={2}>
        {({ users }) => <TopViewers users={users} />}
      </Polled>
    </Section.Root>
  );
}

function TopViewers({ users }: Readonly<{ users: readonly TopUser[] }>) {
  const t = useT();
  const [page, setPage] = useState(1);
  if (users.length === 0) {
    return (
      <EmptyState.Root size="sm" icon="users">
        <EmptyState.Title>{t('admin.topUsersEmpty')}</EmptyState.Title>
      </EmptyState.Root>
    );
  }
  const pageCount = Math.ceil(users.length / CARDS_PER_PAGE);
  const at = Math.min(page, pageCount);
  return (
    <>
      <Grid min={220} gap={16}>
        {users.slice((at - 1) * CARDS_PER_PAGE, at * CARDS_PER_PAGE).map((user) => (
          <TopViewerCard key={user.userId ?? user.username} user={user} />
        ))}
      </Grid>
      {pageCount > 1 ? (
        <Row justify="flex-end" mt={16}>
          <Pagination.Root
            page={at}
            pageCount={pageCount}
            onPageChange={setPage}
            label={t('admin.topUsers')}
          />
        </Row>
      ) : null}
    </>
  );
}

import type { Notification } from '@kromatv/client/notifications';
import { groupInbox, groupNotificationsByDay, INBOX_HEADING_LABEL } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, classes, EmptyState, ListRow, Row, Skeleton, styles, Text } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { NotificationEntry } from '#web/features/notifications/notification-row.component';
import type { NotificationFilter } from '#web/features/notifications/read-state';
import { useShownRows } from '#web/features/notifications/use-shown-rows.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

const NO_ROWS: Notification[] = [];

function useRows(filter: NotificationFilter) {
  const { userQueries } = useWebRuntime().queries;
  const { data, isPending } = useQuery(
    filter === 'archived' ? userQueries.archivedNotifications() : userQueries.notifications(),
  );
  const all = data?.notifications ?? NO_ROWS;
  const rows = useShownRows(all, filter);
  const caughtUp = filter === 'archived' || all.length > 0;
  const empty: NotificationFilter = caughtUp ? filter : 'all';
  return { rows, isPending, empty };
}

/** The drawer's scrolling half: the rows the filter leaves, those that wait for
 * an answer first, then by the day they last arrived. */
export function PanelBody({
  filter,
  onNavigate,
}: Readonly<{ filter: NotificationFilter; onNavigate: () => void }>) {
  const t = useT();
  const { rows, isPending, empty } = useRows(filter);

  if (isPending) {
    return <PanelSkeleton />;
  }
  if (rows.length === 0) {
    return <PanelEmpty filter={empty} />;
  }
  const grouped = filter === 'archived' ? groupNotificationsByDay : groupInbox;
  return grouped(rows).map((group) => (
    // Keyed on the run's first row, not the day: an unsorted inbox can open a
    // second "Earlier" run, and two sections must not share a key.
    <RowSection key={group.items[0]?.id} label={t(INBOX_HEADING_LABEL[group.heading])}>
      {group.items.map((one) => (
        <NotificationEntry
          key={one.id}
          one={one}
          archived={filter === 'archived'}
          onNavigate={onNavigate}
        />
      ))}
    </RowSection>
  ));
}

function RowSection({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <section>
      {/* h3, not h2: the panel header renders the h2. */}
      <h3 className={classes(s.dayLabel)}>
        <Box bg="bg" pt={12} pb={8}>
          <Text variant="meta" color="textDim">
            {label}
          </Text>
        </Box>
      </h3>
      <ListRow.Group size="sm">{children}</ListRow.Group>
    </section>
  );
}

const s = styles({ dayLabel: { position: 'sticky', top: 0, zIndex: 10, m: 0 } });

const EMPTY = {
  archived: ['archive', 'notifications.emptyArchived', 'notifications.emptyArchivedHint'],
  unread: ['checks', 'notifications.emptyUnread', 'notifications.emptyUnreadHint'],
  all: ['bell', 'notifications.empty', 'notifications.emptyHint'],
} as const;

function PanelEmpty({ filter }: Readonly<{ filter: NotificationFilter }>) {
  const t = useT();
  const [icon, title, hint] = EMPTY[filter];
  return (
    <EmptyState.Root size="sm" layout="fill" icon={icon}>
      <EmptyState.Title>{t(title)}</EmptyState.Title>
      <EmptyState.Hint>{t(hint)}</EmptyState.Hint>
    </EmptyState.Root>
  );
}

function PanelSkeleton() {
  return (
    <Box>
      {[0, 1, 2, 3].map((i) => (
        <Row key={i} align="flex-start" gap={12} py={10}>
          <Skeleton w={48} h={48} radius="xl" />
          <Box flex gap={8} pt={4}>
            <Skeleton h={12} w="40%" radius="pill" />
            <Skeleton h={10} w="80%" radius="pill" />
          </Box>
        </Row>
      ))}
    </Box>
  );
}

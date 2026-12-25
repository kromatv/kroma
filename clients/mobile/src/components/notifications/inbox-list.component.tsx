import type { Notification } from '@kromatv/client/notifications';
import { groupInbox, groupNotificationsByDay, INBOX_HEADING_LABEL } from '@kromatv/core';
import { color, ListRow, styles, Text, useTheme } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { RefreshControl, SectionList } from 'react-native';
import { EmptyPage } from '#mobile/components/empty-page.component';
import { NotificationRow } from '#mobile/components/notification-row.component';
import { ErrorView, Loading } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { spacing, type } from '#mobile/lib/theme';
import type { Inbox } from './inbox.hook';

const EMPTY = {
  all: ['bell', 'notifications.empty', 'notifications.emptyHint'],
  unread: ['bell', 'notifications.emptyUnread', 'notifications.emptyUnreadHint'],
  archived: ['archive', 'notifications.emptyArchived', 'notifications.emptyArchivedHint'],
} as const;

interface InboxListProps {
  inbox: Inbox;
  onError(message: string | null): void;
}

/** The rows of the inbox, those that wait for an answer first and the rest by
 *  day, or what stands in for them while it loads, failed or holds none. */
export function InboxList({ inbox, onError }: Readonly<InboxListProps>) {
  const t = useT();
  const { filter, lookup } = inbox;
  const sections = useSections(inbox);

  if (lookup.isPending) {
    return <Loading />;
  }
  if (lookup.isError && !lookup.data) {
    return (
      <ErrorView
        message={t('error.serverBody')}
        retryLabel={t('error.retry')}
        onRetry={() => void lookup.refetch()}
      />
    );
  }
  if (sections.length === 0) {
    const [icon, title, hint] = EMPTY[filter];
    return <EmptyPage icon={icon} title={t(title)} hint={t(hint)} />;
  }
  return <DayList inbox={inbox} sections={sections} onError={onError} />;
}

type Sections = ReturnType<typeof useSections>;

function useSections({ filter, archived, lookup }: Inbox) {
  const t = useT();
  const rows = lookup.data?.notifications;
  return useMemo(() => {
    const listed = (rows ?? []).filter((row) => filter !== 'unread' || !row.read);
    const grouped = archived ? groupNotificationsByDay : groupInbox;
    return grouped(listed).map(({ heading, items }) => ({
      title: t(INBOX_HEADING_LABEL[heading]),
      data: [items],
    }));
  }, [rows, t, filter, archived]);
}

const firstOf = (rows: readonly Notification[]) => rows[0]?.id ?? '';

type RowsProps = InboxListProps & { rows: readonly Notification[] };

function DayRows({ rows, inbox: { canArchive, archived }, onError }: Readonly<RowsProps>) {
  return (
    <ListRow.Group>
      {rows.map((row) => (
        <NotificationRow
          key={row.id}
          row={row}
          canArchive={canArchive}
          archived={archived}
          onError={onError}
        />
      ))}
    </ListRow.Group>
  );
}

type DayListProps = InboxListProps & { sections: Sections };

function DayList({ inbox, sections, onError }: Readonly<DayListProps>) {
  const { lookup } = inbox;
  const theme = useTheme();

  return (
    <SectionList
      sections={sections}
      keyExtractor={firstOf}
      contentContainerStyle={s.list}
      stickySectionHeadersEnabled
      refreshControl={
        <RefreshControl
          refreshing={lookup.isRefetching}
          onRefresh={() => void lookup.refetch()}
          tintColor={color('textMuted', theme)}
        />
      }
      renderSectionHeader={({ section }) => <Text style={s.day}>{section.title}</Text>}
      renderItem={({ item }) => <DayRows rows={item} inbox={inbox} onError={onError} />}
    />
  );
}

const s = styles({
  list: { px: spacing.md, pb: spacing.xl, ...boxed(contentWidth.reading) },
  day: {
    ...type.small,
    pt: spacing.md,
    pb: spacing.sm,
    bg: 'bg',
    color: 'textDim',
    fontWeight: '600',
  },
});

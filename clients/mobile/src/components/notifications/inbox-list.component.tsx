import { groupNotificationsByDay, NOTIFICATION_DAY_LABEL } from '@kromatv/core';
import { color, styles, Text, useStyles, useTheme } from '@kromatv/ui/kit';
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

/** The rows of the inbox by day, or what stands in for them while it loads,
 *  failed or holds none. */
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

function useSections({ filter, lookup }: Inbox) {
  const t = useT();
  const rows = lookup.data?.notifications;
  return useMemo(() => {
    const listed = (rows ?? []).filter((row) => filter !== 'unread' || !row.read);
    return groupNotificationsByDay(listed).map(({ day, items }) => ({
      title: t(NOTIFICATION_DAY_LABEL[day]),
      data: items,
    }));
  }, [rows, t, filter]);
}

function DayList({
  inbox: { lookup, canArchive, archived },
  sections,
  onError,
}: Readonly<InboxListProps & { sections: Sections }>) {
  const s = useStyles(sDefinition);
  const theme = useTheme();

  return (
    <SectionList
      sections={sections}
      keyExtractor={(row) => row.id}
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
      renderItem={({ item }) => (
        <NotificationRow row={item} canArchive={canArchive} archived={archived} onError={onError} />
      )}
    />
  );
}

const sDefinition = styles({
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

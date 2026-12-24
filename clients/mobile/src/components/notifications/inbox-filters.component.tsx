import { Box, Chip, styles } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';
import type { Inbox, InboxFilter } from './inbox.hook';

/** The chips that choose which rows are listed. The archive has one only where
 *  the server keeps it. */
export function InboxFilters({ inbox }: Readonly<{ inbox: Inbox }>) {
  const t = useT();
  const { filter, setFilter, unread, canArchive } = inbox;
  const chip = (value: InboxFilter, label: string) => (
    <Chip label={label} active={filter === value} onPress={() => setFilter(value)} />
  );

  return (
    <Box style={s.filters}>
      {chip('all', t('notifications.filterAll'))}
      {chip(
        'unread',
        unread > 0
          ? t('notifications.filterUnreadCount', { count: unread })
          : t('notifications.filterUnread'),
      )}
      {canArchive ? chip('archived', t('notifications.filterArchived')) : null}
    </Box>
  );
}

const s = styles({
  filters: {
    row: true,
    gap: spacing.sm,
    px: spacing.md,
    py: spacing.sm,
    ...boxed(contentWidth.reading),
  },
});

import type { NotificationsView } from '@kromatv/client/notifications';
import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { useArchivedNotifications, useMarkSeen, useNotifications } from '#mobile/lib/notifications';

export type InboxFilter = 'all' | 'unread' | 'archived';

const EMPTY = { canArchive: false, unread: 0 };

export type Inbox = ReturnType<typeof useInbox>;

/** The inbox as its page reads it: the filter chosen, the read behind it, and
 *  whether that is the archive. Every row counts as seen while the page is in
 *  front. */
export function useInbox() {
  const [filter, setFilter] = useState<InboxFilter>('all');
  const inbox = useNotifications();
  const { canArchive, unread } = inbox.data ?? EMPTY;
  const archived = canArchive && filter === 'archived';
  const archive = useArchivedNotifications(archived);
  useSeenInFront(inbox.data);
  return { filter, setFilter, canArchive, unread, archived, lookup: archived ? archive : inbox };
}

// Once per arrival: a server that refuses the write counts the same rows again.
function useSeenInFront(inbox: NotificationsView | undefined): void {
  const focused = useIsFocused();
  const markSeen = useEffectEvent(useMarkSeen());
  const newest = inbox?.notifications[0];
  const arrival = newest ? `${newest.id} ${newest.updatedAt}` : null;
  useEffect(() => {
    if (focused && arrival) {
      markSeen();
    }
  }, [focused, arrival]);
}

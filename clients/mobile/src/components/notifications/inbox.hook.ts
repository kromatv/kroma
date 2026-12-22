import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { useArchivedNotifications, useMarkSeen, useNotifications } from '#mobile/lib/notifications';

export type InboxFilter = 'all' | 'unread' | 'archived';

const EMPTY = { canArchive: false, unread: 0, unseen: 0 };

export type Inbox = ReturnType<typeof useInbox>;

/** The inbox as its page reads it: the filter chosen, the read behind it, and
 *  whether that is the archive. Every row counts as seen while the page is in
 *  front. */
export function useInbox() {
  const [filter, setFilter] = useState<InboxFilter>('all');
  const inbox = useNotifications();
  const { canArchive, unread, unseen } = inbox.data ?? EMPTY;
  const archived = canArchive && filter === 'archived';
  const archive = useArchivedNotifications(archived);
  useSeenInFront(unseen);
  return { filter, setFilter, canArchive, unread, archived, lookup: archived ? archive : inbox };
}

function useSeenInFront(unseen: number): void {
  const focused = useIsFocused();
  const markSeen = useMarkSeen();
  useEffect(() => {
    if (focused && unseen > 0) {
      markSeen();
    }
  }, [focused, unseen, markSeen]);
}

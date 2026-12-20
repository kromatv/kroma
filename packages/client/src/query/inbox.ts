import type { QueryClient as Cache, QueryKey } from '@tanstack/react-query';
import type { ServerEvent } from '../api/events';
import type { NotificationsView } from '../api/notifications';

/** What the event socket's notification frames do to the inbox cached under
 *  `key`: a row arriving or read moves the badge to the counts the frame
 *  carries, so it is right even where the list is never fetched, and every
 *  frame, a row changed elsewhere included, refetches the list where it is
 *  shown. */
export function inboxListener(cache: Cache, key: QueryKey): (event: ServerEvent) => void {
  const refetch = () => void cache.invalidateQueries({ queryKey: key, refetchType: 'active' });
  return (event) => {
    if (event.type === 'notification.updated') {
      refetch();
      return;
    }
    if (event.type !== 'notification.created' && event.type !== 'notification.read') {
      return;
    }
    const counts = { unread: event.unread, unseen: event.unseen ?? event.unread };
    cache.setQueryData(key, (prev: NotificationsView | undefined) =>
      prev ? { ...prev, ...counts } : prev,
    );
    refetch();
  };
}

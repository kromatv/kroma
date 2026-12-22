import type { Notification } from '@kromatv/client/notifications';
import { useState } from 'react';
import {
  NO_STICKY,
  type NotificationFilter,
  unreadView,
} from '#web/features/notifications/read-state';

const sameMembers = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
  a.size === b.size && [...a].every((id) => b.has(id));

/** The rows `filter` leaves on screen. A row marked read while only unread ones
 *  are shown stays until the filter changes, so it can still be put back. */
export function useShownRows(rows: Notification[], filter: NotificationFilter): Notification[] {
  const [sticky, setSticky] = useState(NO_STICKY);
  const shown = filter === 'unread' ? unreadView(rows, sticky) : { rows, sticky: NO_STICKY };
  if (!sameMembers(shown.sticky, sticky)) {
    setSticky(shown.sticky);
  }
  return shown.rows;
}

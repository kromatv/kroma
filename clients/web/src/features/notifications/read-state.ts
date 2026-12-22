import type {
  Notification,
  NotificationId,
  NotificationsView,
} from '@kromatv/client/notifications';

/** Which rows the panel is showing. */
export type NotificationFilter = 'all' | 'unread' | 'archived';

/** One row on its way to `read`. */
export interface ReadMove {
  id: NotificationId;
  read: boolean;
}

/** The view once `move` is made, before the server says so: the row changes side
 * and the badge follows. */
export function applyRead(view: NotificationsView, { id, read }: ReadMove): NotificationsView {
  if (!view.notifications.some((row) => row.id === id && row.read !== read)) {
    return view;
  }
  return {
    ...view,
    notifications: view.notifications.map((row) => (row.id === id ? { ...row, read } : row)),
    unread: Math.max(0, view.unread + (read ? -1 : 1)),
  };
}

/** The empty membership a filter starts from, shared so switching to "All"
 *  costs no allocation. */
export const NO_STICKY: ReadonlySet<string> = new Set<string>();

/**
 * Which rows the "Unread" filter shows: everything still unread, plus anything
 * the reader marked read while the filter was on, so the toggle that would put
 * a row back never disappears with it. The returned `sticky` set replaces the
 * one passed in, so ids the server has since dropped fall out.
 */
export function unreadView(
  rows: Notification[],
  sticky: ReadonlySet<string>,
): { rows: Notification[]; sticky: ReadonlySet<string> } {
  const shown = rows.filter((row) => !row.read || sticky.has(row.id));
  return { rows: shown, sticky: new Set(shown.map((row) => row.id)) };
}

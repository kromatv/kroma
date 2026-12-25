import type { RequestContext } from '../../core/client';
import type { NotificationId } from './ids';
import { pushApi } from './push';
import {
  DeliveriesView,
  InboxCounts,
  type NotificationAction,
  NotificationPrefs,
  NotificationsView,
  type PrefsUpdate,
  PressAnswer,
} from './schemas';

/** The notification centre. Every call is scoped to the signed-in account: the
 * server takes the user from the session and ignores any id that says otherwise. */
export default function notificationsApi(ctx: RequestContext) {
  return {
    push: pushApi(ctx),

    /** Newest first. `archived` lists the ones put away instead. */
    list: (shelf: { archived?: boolean } = {}) =>
      ctx.get(
        '/notifications',
        NotificationsView,
        shelf.archived ? { query: { archived: true } } : undefined,
      ),

    /** Newest first. Names the device and never its address. */
    deliveries: () => ctx.get('/notifications/deliveries', DeliveriesView),

    markRead: (ids: NotificationId[]) =>
      ctx.post('/notifications/read', InboxCounts, { body: { ids } }),

    /** No "all" here: it is a row's own action. */
    markUnread: (ids: NotificationId[]) =>
      ctx.post('/notifications/unread', InboxCounts, { body: { ids } }),

    /** Without `ids` the server reads "all". */
    markAllRead: () => ctx.post('/notifications/read', InboxCounts, { body: {} }),

    /** Every row counts as seen, and the badge clears. */
    markSeen: () => ctx.post('/notifications/seen', InboxCounts, { body: {} }),

    /** They leave the inbox and the badge. */
    archive: (ids: NotificationId[]) =>
      ctx.post('/notifications/archive', InboxCounts, { body: { ids } }),

    /** Past the page the panel shows too. */
    archiveRead: () => ctx.post('/notifications/archive/read', InboxCounts, { body: {} }),

    unarchive: (ids: NotificationId[]) =>
      ctx.post('/notifications/unarchive', InboxCounts, { body: { ids } }),

    /** Only the first press is kept. */
    interacted: (id: NotificationId) =>
      ctx.post('/notifications/:id/interacted', { params: { id } }),

    /** `action` is the button's id or its verb. The server runs an `api` one with this session, and
     * a `link` one answers where to go. The row counts as read. */
    press: (id: NotificationId, action: string) =>
      ctx.post('/notifications/:id/actions/:action', PressAnswer, { params: { id, action } }),

    /** For a server older than archive. */
    delete: (id: NotificationId) => ctx.delete('/notifications/:id', { params: { id } }),

    prefs: () => ctx.get('/notifications/prefs', NotificationPrefs),

    /** Answers the matrix it leaves. */
    setPrefs: (update: PrefsUpdate) =>
      ctx.put('/notifications/prefs', NotificationPrefs, { body: update }),

    /** `href` already has the `/api` the transport adds, so it is taken off first. */
    runAction: (action: Pick<NotificationAction, 'href' | 'method'>): Promise<void> => {
      const path = action.href.replace(/^\/api/, '');
      switch (action.method?.toUpperCase()) {
        case 'DELETE':
          return ctx.delete(path);
        case 'PUT':
          return ctx.put(path);
        case 'PATCH':
          return ctx.patch(path);
        default:
          return ctx.post(path);
      }
    },
  };
}

declare module '../../core/client' {
  interface Domains {
    notifications: ReturnType<typeof notificationsApi>;
  }
}

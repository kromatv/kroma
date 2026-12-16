import { useKromaClient, useWebRuntime } from '#web/shared/lib/providers/web-runtime';
// The server addresses `notification.created` / `notification.read` to the
// recipient: a socket only ever receives its own account's, so nothing that
// arrives here needs filtering.

import { KromaEvents } from '@kromatv/client/events';
import type { NotificationId, NotificationsView } from '@kromatv/client/notifications';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { apiBase } from '#web/shared/lib/connection/api';

/** Subscribe to notification pushes and keep the cached inbox + badge in sync. */
export function useNotificationStream(): void {
  const eventClient = useKromaClient();

  const webRuntime = useWebRuntime();

  const queryClient = useQueryClient();
  useEffect(() => {
    const ev = new KromaEvents(apiBase(), {
      token: () => eventClient.sessionToken,
      refresh: () => eventClient.refreshSession(),

      onEvent: (e) => {
        if (e.type !== 'notification.created' && e.type !== 'notification.read') {
          return;
        }
        // Patch the badge from the event's own count, so it is right even when
        // the panel is closed and the list is never refetched.
        const counts = { unread: e.unread, unseen: e.unseen ?? e.unread };
        queryClient.setQueryData(
          webRuntime.queries.userQueries.notifications().queryKey,
          (prev: NotificationsView | undefined) => (prev ? { ...prev, ...counts } : prev),
        );
        void queryClient.invalidateQueries({
          queryKey: webRuntime.queries.userQueries.notifications().queryKey,
          refetchType: 'active',
        });
      },
    });
    ev.connect();
    return () => ev.close();
  }, [
    queryClient,
    eventClient.sessionToken,
    eventClient,
    webRuntime.queries.userQueries.notifications,
  ]);
}

/** Kept live by {@link useNotificationStream}. */
export function useUnreadCount(): number {
  const webRuntime = useWebRuntime();

  const { data } = useQuery({
    ...webRuntime.queries.userQueries.notifications(),
    select: (v) => v.unread,
  });
  return data ?? 0;
}

/** What the bell badge counts: rows not seen since the panel was last opened.
 * Kept live by {@link useNotificationStream}. */
export function useUnseenCount(): number {
  const webRuntime = useWebRuntime();

  const { data } = useQuery({
    ...webRuntime.queries.userQueries.notifications(),
    select: (v) => v.unseen,
  });
  return data ?? 0;
}

/** Clears the badge: every row in the inbox counts as seen once the panel has
 * been open. The badge drops in the frame it is called; a write the server
 * refuses is settled by the refetch. */
export function useMarkSeen(): () => void {
  const webRuntime = useWebRuntime();

  const queryClient = useQueryClient();
  return useMemo(() => {
    const key = webRuntime.queries.userQueries.notifications().queryKey;
    return () => {
      const current = queryClient.getQueryData<NotificationsView>(key);
      if (!current || current.unseen === 0) {
        return;
      }
      queryClient.setQueryData(key, { ...current, unseen: 0 });
      const settle = () => void queryClient.invalidateQueries({ queryKey: key });
      webRuntime.client.notifications.markSeen().then(settle, settle);
    };
  }, [queryClient, webRuntime.queries.userQueries.notifications, webRuntime.client]);
}

/** Which rows the panel is showing. */
export type NotificationFilter = 'all' | 'unread' | 'archived';

/** The optimistic patch behind {@link useReadState}, without the transport:
 * the rows named by `ids` move to `read`, and the badge follows by however many
 * of them actually changed side. */
export function applyRead(
  view: NotificationsView,
  ids: string[],
  read: boolean,
): NotificationsView {
  const wanted = new Set(ids);
  let delta = 0;
  const notifications = view.notifications.map((n) => {
    if (!wanted.has(n.id) || n.read === read) {
      return n;
    }
    delta += read ? -1 : 1;
    return { ...n, read };
  });
  return delta === 0 ? view : { ...view, notifications, unread: Math.max(0, view.unread + delta) };
}

/**
 * Which rows the "Unread" filter shows: everything still unread, plus anything
 * the reader marked read while the filter was on.
 *
 * Without the second half, pressing the read toggle would delete the row from
 * under the control that would put it back, so the one affordance the panel
 * exists to offer would be the one that cannot be undone. The returned `sticky`
 * set replaces the one passed in, so ids the server has since dropped fall out
 * rather than accumulating for the life of the tab.
 */
export function unreadView(
  items: NotificationsView['notifications'],
  sticky: ReadonlySet<string>,
): { items: NotificationsView['notifications']; sticky: ReadonlySet<string> } {
  const next = new Set<string>();
  for (const item of items) {
    if (!item.read || sticky.has(item.id)) {
      next.add(item.id);
    }
  }
  return { items: items.filter((item) => next.has(item.id)), sticky: next };
}

/** The empty membership a filter starts from, shared so switching to "All"
 *  costs no allocation. */
export const NO_STICKY: ReadonlySet<string> = new Set<string>();

/**
 * Move rows between read and unread, one row or one folded run at a time.
 *
 * The cache is patched before the request leaves, so the control answers in the
 * frame it was pressed. A rejected write is put back at once rather than left
 * for the refetch: a dot that flips, sits wrong for a second and then snaps
 * back is the most confusing way to say a write did not happen.
 */
export function useReadState(): {
  markRead: (ids: NotificationId[]) => void;
  markUnread: (ids: NotificationId[]) => void;
} {
  const webRuntime = useWebRuntime();

  const queryClient = useQueryClient();
  return useMemo(() => {
    const key = webRuntime.queries.userQueries.notifications().queryKey;
    const patch = (ids: NotificationId[], read: boolean) => {
      queryClient.setQueryData(key, (prev: NotificationsView | undefined) =>
        prev ? applyRead(prev, ids, read) : prev,
      );
    };
    const settle = () => {
      void queryClient.invalidateQueries({ queryKey: key });
    };
    const write = (ids: NotificationId[], read: boolean) => {
      if (ids.length === 0) {
        return;
      }
      patch(ids, read);
      const client = webRuntime.client;
      const sent = read ? client.notifications.markRead(ids) : client.notifications.markUnread(ids);
      sent.then(settle, () => {
        patch(ids, !read);
        settle();
      });
    };
    return {
      markRead: (ids: NotificationId[]) => write(ids, true),
      markUnread: (ids: NotificationId[]) => write(ids, false),
    };
  }, [queryClient, webRuntime.queries.userQueries.notifications, webRuntime.client]);
}

/** `everOpened` latches, so the inbox is not fetched on every page load merely
 * to render a bell. */
export function usePanelState(): {
  open: boolean;
  setOpen: (open: boolean) => void;
  everOpened: boolean;
} {
  const [open, setOpen] = useState(false);
  const [everOpened, setEverOpened] = useState(false);
  return {
    open,
    everOpened,
    // The latch only ever goes true: closing must not unmount the inbox query,
    // or every reopen would refetch from scratch.
    setOpen: (next: boolean) => {
      if (next) {
        setEverOpened(true);
      }
      setOpen(next);
    },
  };
}

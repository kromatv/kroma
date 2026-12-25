import { KromaEvents } from '@kromatv/client/events';
import type { NotificationId, NotificationsView } from '@kromatv/client/notifications';
import { inboxListener } from '@kromatv/client/query';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { applyRead, type ReadMove } from '#web/features/notifications/read-state';
import { apiBase } from '#web/shared/lib/connection/api';
import { useViewerId } from '#web/shared/lib/providers/auth-context';
import { useKromaClient, useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** Subscribe to the notification pushes of the person signed in and keep the
 * cached inbox + badge in sync. The server sends an account its own rows alone,
 * so nothing here filters. */
export function useNotificationStream(): void {
  const client = useKromaClient();
  const { queries } = useWebRuntime();
  const queryClient = useQueryClient();
  const viewer = useViewerId();
  useEffect(() => {
    if (!viewer) {
      return undefined;
    }
    const events = new KromaEvents(apiBase(), {
      token: () => client.sessionToken,
      refresh: () => client.refreshSession(),
      onEvent: inboxListener(queryClient, queries.userQueries.notifications().queryKey),
    });
    events.connect();
    return () => events.close();
  }, [queryClient, queries, client, viewer]);
}

function useInboxCount(count: 'unread' | 'unseen'): number {
  const { queries } = useWebRuntime();
  const { data = 0 } = useQuery({
    ...queries.userQueries.notifications(),
    select: (inbox) => inbox[count],
  });
  return data;
}

/** Kept live by {@link useNotificationStream}. */
export function useUnreadCount(): number {
  return useInboxCount('unread');
}

/** What the bell badge counts: rows not seen since the panel was last opened.
 * Kept live by {@link useNotificationStream}. */
export function useUnseenCount(): number {
  return useInboxCount('unseen');
}

/** Clears the badge: every row in the inbox counts as seen once the panel has
 * been open. The badge drops in the frame it is called; a write the server
 * refuses is settled by the refetch. */
export function useMarkSeen(): () => void {
  const { client, queries } = useWebRuntime();
  const queryClient = useQueryClient();
  return () => {
    const key = queries.userQueries.notifications().queryKey;
    const current = queryClient.getQueryData<NotificationsView>(key);
    if (!current || current.unseen === 0) {
      return;
    }
    queryClient.setQueryData(key, { ...current, unseen: 0 });
    const settle = () => void queryClient.invalidateQueries({ queryKey: key });
    client.notifications.markSeen().then(settle, settle);
  };
}

/**
 * Move a row between read and unread, or every row to read.
 *
 * The cache is patched before the request leaves, so the control answers in the
 * frame it was pressed. A rejected write is put back at once rather than left
 * for the refetch: a dot that flips, sits wrong for a second and then snaps
 * back is the most confusing way to say a write did not happen.
 */
export function useReadState() {
  const { client, queries } = useWebRuntime();
  const queryClient = useQueryClient();
  const key = queries.userQueries.notifications().queryKey;
  const settle = () => queryClient.invalidateQueries({ queryKey: key });
  const patch = (move: ReadMove) =>
    queryClient.setQueryData(key, (inbox: NotificationsView | undefined) =>
      inbox ? applyRead(inbox, move) : inbox,
    );
  const make = (move: ReadMove, write: (ids: NotificationId[]) => Promise<unknown>) => {
    patch(move);
    void write([move.id])
      .catch(() => patch({ ...move, read: !move.read }))
      .finally(() => void settle());
  };
  return {
    markRead: (id: NotificationId) => make({ id, read: true }, client.notifications.markRead),
    markUnread: (id: NotificationId) => make({ id, read: false }, client.notifications.markUnread),
    markAllRead: () => client.notifications.markAllRead().then(settle),
  };
}

/** `everOpened` latches, so the inbox is not fetched on every page load merely
 * to render a bell, and closing the panel does not unmount its query. */
export function usePanelState() {
  const [open, setOpen] = useState(false);
  const [everOpened, setEverOpened] = useState(false);
  const show = () => {
    setEverOpened(true);
    setOpen(true);
  };
  return { open, everOpened, show, hide: () => setOpen(false) };
}

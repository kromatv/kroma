import type { NotificationId, NotificationsView } from '@kromatv/client/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { applyRead, type ReadMove } from '#web/features/notifications/read-state';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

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

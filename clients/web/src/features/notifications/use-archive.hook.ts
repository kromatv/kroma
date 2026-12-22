import type { NotificationId } from '@kromatv/client/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/**
 * Put rows away and bring them back. Both shelves are refetched once the server
 * has answered, since a row moves from one list to the other and only the
 * server knows the order it lands in.
 */
export function useArchive() {
  const { client, queries } = useWebRuntime();
  const queryClient = useQueryClient();
  const settled = async (write: Promise<unknown>) => {
    const { notifications, archivedNotifications } = queries.userQueries;
    try {
      await write;
    } finally {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: notifications().queryKey }),
        queryClient.invalidateQueries({ queryKey: archivedNotifications().queryKey }),
      ]);
    }
  };
  return {
    archiveRead: () => settled(client.notifications.archiveRead()),
    unarchive: (id: NotificationId) => settled(client.notifications.unarchive([id])),
  };
}

import { useAccountStream, useInboxCount, useMarkInboxSeen } from '@kromatv/app';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useClient, useSession } from '#mobile/lib/session';

export type { Notification } from '@kromatv/client/notifications';
export { notificationPath } from './route';

/** Opens the stream while signed in. Mount once, near the root. */
export function useNotificationStream(): void {
  const { status, client, user } = useSession();
  useAccountStream(client, status === 'signedIn' && user ? user.id : null);
}

/** The inbox, newest first. */
export function useNotifications() {
  return useQuery({ ...useClient().query.notifications.list(), staleTime: 30_000 });
}

/** The rows put away. Only a server that keeps an archive is asked. */
export function useArchivedNotifications(enabled: boolean) {
  const client = useClient();
  return useQuery({
    ...client.query.notifications.list({ archived: true }),
    staleTime: 30_000,
    enabled,
  });
}

/** What the bell counts: rows not seen since the inbox was last open. */
export const useUnseenCount = (): number => useInboxCount(useClient(), 'unseen');

export const useMarkSeen = (): (() => void) => useMarkInboxSeen(useClient());

export function useRefreshNotifications(): () => void {
  const queryClient = useQueryClient();
  const { queryKey } = useClient().query.notifications.list();
  return () => void queryClient.invalidateQueries({ queryKey });
}

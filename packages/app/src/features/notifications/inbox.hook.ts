import type { NotificationsView } from '@kromatv/client/notifications';
import type { QueryClient } from '@kromatv/client/query';
import { useQuery, useQueryClient } from '@tanstack/react-query';

const FRESH_MS = 30_000;

/** How many rows of the inbox are unread, or not seen since it was last open.
 *  Zero until the inbox is read. */
export function useInboxCount(client: QueryClient, count: 'unread' | 'unseen'): number {
  const { data = 0 } = useQuery({
    ...client.query.notifications.list(),
    staleTime: FRESH_MS,
    select: (inbox: NotificationsView) => inbox[count],
  });
  return data;
}

/** Clears the bell: everything in the inbox counts as seen once it has been
 *  open. A write the server refuses is settled by the refetch, which puts the
 *  count back. */
export function useMarkInboxSeen(client: QueryClient): () => void {
  const queryClient = useQueryClient();
  return () => {
    const { queryKey } = client.query.notifications.list();
    const inbox = queryClient.getQueryData<NotificationsView>(queryKey);
    if (!inbox || inbox.unseen === 0) {
      return;
    }
    queryClient.setQueryData(queryKey, { ...inbox, unseen: 0 });
    const settle = () => void queryClient.invalidateQueries({ queryKey });
    client.notifications.markSeen().then(settle, settle);
  };
}

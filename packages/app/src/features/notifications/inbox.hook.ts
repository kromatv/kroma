import { KromaEvents } from '@kromatv/client/events';
import type { NotificationsView } from '@kromatv/client/notifications';
import { inboxListener, type QueryClient } from '@kromatv/client/query';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

const FRESH_MS = 30_000;

/** Keeps the cached inbox and its counts in step with what the server says
 *  while `account` is signed in, over an event stream of its own. Mount once,
 *  near the root. */
export function useInboxStream(client: QueryClient | null, account: string | null): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!client || !account) {
      return undefined;
    }
    const events = new KromaEvents(client.baseUrl, {
      token: () => client.sessionToken,
      refresh: () => client.refreshSession(),
      onEvent: inboxListener(queryClient, client.query.notifications.list().queryKey),
    });
    events.connect();
    return () => events.close();
  }, [client, account, queryClient]);
}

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

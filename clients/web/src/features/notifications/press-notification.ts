import type { NotificationId, NotificationsView, PressAnswer } from '@kromatv/client/notifications';
import type { QueryClient } from '@tanstack/react-query';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';

/** One button of one row, as the drawer and a web push both name it. */
export interface Press {
  id: NotificationId;
  action: string;
}

/** The cache patch a press brings at once: the row reads read and the badge
 *  takes the server's counts. Whether the row settled comes with the refetch. */
export function applyPress(
  view: NotificationsView,
  id: NotificationId,
  answer: PressAnswer,
): NotificationsView {
  return {
    ...view,
    unread: answer.unread,
    unseen: answer.unseen,
    notifications: view.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
  };
}

/** Presses a row's button with this tab's session, then refreshes the inbox.
 *  Resolves with where a link button goes, and rejects with the server's
 *  refusal. */
export async function pressNotification(
  runtime: Pick<WebRuntime, 'client' | 'queries'>,
  queryClient: QueryClient,
  press: Press,
): Promise<string | undefined> {
  const key = runtime.queries.userQueries.notifications().queryKey;
  try {
    const answer = await runtime.client.notifications.press(press.id, press.action);
    queryClient.setQueryData(key, (prev: NotificationsView | undefined) =>
      prev ? applyPress(prev, press.id, answer) : prev,
    );
    return answer.href;
  } finally {
    void queryClient.invalidateQueries({ queryKey: key });
  }
}

import { Notification } from '@kromatv/client/notifications';

/** A row that arrived a moment ago, unread, unless `over` says otherwise. Its
 *  title is its news. */
export function arrived(id: string, over: object = {}): Notification {
  return Notification.parse({
    id,
    category: 'media',
    event: 'custom',
    title: `Title ${id}`,
    body: `Body ${id}`,
    read: false,
    createdAt: Date.now(),
    ...over,
  });
}

/** A button that answers on the server, so its row waits for the reader. */
export const APPROVE = {
  id: 'approve',
  label: 'Approve',
  kind: 'api',
  href: '/api/requests/r1/approve',
};

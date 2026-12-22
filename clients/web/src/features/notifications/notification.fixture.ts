import { Notification } from '@kromatv/client/notifications';

/** A row that arrived a moment ago, unread, unless `over` says otherwise. */
export function arrived(id: string, over: object = {}): Notification {
  return Notification.parse({
    id,
    category: 'media',
    event: 'media.added',
    title: `Title ${id}`,
    body: `Body ${id}`,
    read: false,
    createdAt: Date.now(),
    ...over,
  });
}

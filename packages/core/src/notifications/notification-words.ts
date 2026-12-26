import type { KnownNotificationEvent, Notification } from '@kromatv/client/notifications';

/** A notification's words in the order they are read: `news` is what this one
 *  says that no other does, `kind` the heading every row of its event shares,
 *  and `detail` what explains the news. */
export interface NotificationWords {
  kind: string | null;
  news: string;
  detail: string | null;
}

const NEWS_IN_BODY: ReadonlySet<string> = new Set<KnownNotificationEvent>([
  'request.submitted',
  'request.approved',
  'request.denied',
  'request.available',
  'media.added',
  'media.episode',
  'media.suggested',
  'report.submitted',
  'report.resolved',
  'report.dismissed',
  'download.imported',
  'download.failed',
  'system.job.failed',
  'system.join.requested',
]);

/** Sorts a notification's title and body into {@link NotificationWords}. An
 *  event about one title or one person is told by its body ("Shogun, 3
 *  episodes"); any other, one this client does not know included, by its
 *  title. */
export function notificationWords({
  event,
  title,
  body,
}: Pick<Notification, 'event' | 'title' | 'body'>): NotificationWords {
  if (!body) {
    return { kind: null, news: title, detail: null };
  }
  return NEWS_IN_BODY.has(event)
    ? { kind: title, news: body, detail: null }
    : { kind: null, news: title, detail: body };
}

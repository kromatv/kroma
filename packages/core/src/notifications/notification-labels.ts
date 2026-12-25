// How a notification list reads, once: what each preference bucket is called,
// and which day heading a row falls under. A reader should get the same words
// and grouping whichever KROMA client they're looking at; the exhaustive
// `Record`s below make a new category or day heading impossible to add
// without writing its copy.

import type {
  DeliveryStatus,
  Notification,
  NotificationCategory,
} from '@kromatv/client/notifications';
import type { MessageKey } from '@kromatv/i18n';
import { awaitsAnswer } from './notification-actions';

/** The five preference buckets, named as a reader sees them in their settings. */
export const NOTIFICATION_CATEGORY_LABEL: Record<NotificationCategory, MessageKey> = {
  requests: 'notifications.category.requests',
  media: 'notifications.category.media',
  reports: 'notifications.category.reports',
  downloads: 'notifications.category.downloads',
  system: 'notifications.category.system',
};

/** What became of a push, as a reader sees it. */
export const DELIVERY_STATUS_LABEL: Record<DeliveryStatus, MessageKey> = {
  sent: 'notifications.deliverySent',
  failed: 'notifications.deliveryFailed',
  skipped_muted: 'notifications.deliveryMuted',
  throttled: 'notifications.deliveryThrottled',
  gone: 'notifications.deliveryGone',
};

/** The badge tone each outcome wears, so a list of them reads at a glance. */
export const DELIVERY_STATUS_TONE: Record<DeliveryStatus, 'success' | 'danger' | 'neutral'> = {
  sent: 'success',
  failed: 'danger',
  skipped_muted: 'neutral',
  throttled: 'neutral',
  gone: 'danger',
};

/** Which day a row sits under. */
export type NotificationDay = 'today' | 'yesterday' | 'earlier';

/** A heading of the inbox: a day, or the rows that wait for an answer. */
export type InboxHeading = 'waiting' | NotificationDay;

export const INBOX_HEADING_LABEL: Record<InboxHeading, MessageKey> = {
  waiting: 'notifications.groupWaiting',
  today: 'notifications.groupToday',
  yesterday: 'notifications.groupYesterday',
  earlier: 'notifications.groupEarlier',
};

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Calendar days, not elapsed hours: "yesterday" has to mean yesterday at
 * 23:50 too. Stepping back a day through `startOfDay` keeps it right across a
 * DST boundary, where "now minus 24h" is off by an hour. */
export function notificationDayOf(at: number, now: number): NotificationDay {
  const day = startOfDay(at);
  if (day >= startOfDay(now)) {
    return 'today';
  }
  if (day >= startOfDay(now - 86_400_000)) {
    return 'yesterday';
  }
  return 'earlier';
}

/** When a row last had something to say: its latest emission, falling back to
 * when it was written for a server that sends none. */
export function notificationUpdatedAt(item: Notification): number {
  return item.updatedAt ?? item.createdAt;
}

/** The rows one heading of an inbox stands over. */
export interface NotificationGroup<Heading extends InboxHeading = InboxHeading> {
  heading: Heading;
  items: Notification[];
}

/** Runs of consecutive same-day rows, in the order the server sent them: the
 * list stays newest-first and is never re-sorted underneath the reader. */
export function groupNotificationsByDay(
  items: readonly Notification[],
): NotificationGroup<NotificationDay>[] {
  const now = Date.now();
  const groups: NotificationGroup<NotificationDay>[] = [];
  for (const item of items) {
    const day = notificationDayOf(notificationUpdatedAt(item), now);
    const last = groups.at(-1);
    if (last?.heading === day) {
      last.items.push(item);
    } else {
      groups.push({ heading: day, items: [item] });
    }
  }
  return groups;
}

/** An inbox under its headings: first what waits for the reader's answer,
 * whatever its age, then the rest by day. */
export function groupInbox(items: readonly Notification[]): NotificationGroup[] {
  const waiting = items.filter(awaitsAnswer);
  const days = groupNotificationsByDay(items.filter((item) => !awaitsAnswer(item)));
  return waiting.length > 0 ? [{ heading: 'waiting', items: waiting }, ...days] : days;
}

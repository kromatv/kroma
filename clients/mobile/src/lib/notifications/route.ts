import { tmdbKindOf } from '@kromatv/client/discovery';
import { type Notification, RequestEventData } from '@kromatv/client/notifications';
import { notificationLink } from '@kromatv/core';

const REQUESTS_HUB = '/requests';

/**
 * The address of the web app a notification opens on a phone: the one
 * {@link notificationLink} names, except a request whose title is not in the
 * library yet, which opens that title's discovery page, as the phone has no
 * requests page. `undefined` when the notification points nowhere.
 */
export function notificationPath(row: Notification): string | undefined {
  const link = notificationLink(row);
  if (link !== REQUESTS_HUB) {
    return link;
  }
  const request = RequestEventData.safeParse(row.data).data;
  return request ? `/discover/${tmdbKindOf(request.kind)}/${request.tmdbId}` : link;
}

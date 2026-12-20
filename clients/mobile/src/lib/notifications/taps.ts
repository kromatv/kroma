// What happens when someone taps a push.
//
// A body tap opens the app at the linked screen; an action-button tap may not
// (`opensAppToForeground: false`). Approving a request from the lock screen
// must not launch the app. APNs only shows pre-registered button labels, so
// the payload names the action each button stands for.

import type { KromaClient } from '@kromatv/client';
import type { Notification, NotificationAction } from '@kromatv/client/notifications';
import { notificationLink } from '@kromatv/core';
import type * as Notifications from 'expo-notifications';
import { z } from 'zod';
import { type AdminDestination, pathDestination } from '#mobile/lib/admin-routes';

import { notificationPath } from './route';

const NO_MODULE_PAGES: ReadonlySet<string> = new Set();

export const PushAction = z.object({
  id: z.string().nonempty(),
  method: z.string().nonempty().catch('POST'),
  href: z.string().nonempty(),
});
export type PushAction = z.infer<typeof PushAction>;

// Every FCM `data` value must be a string, so Android sends actions as an
// encoded string while iOS sends an array; a malformed button is dropped
// rather than failing the whole payload.
const PushActions = z
  .union([z.string().transform(jsonOrNull), z.unknown()])
  .pipe(z.array(z.unknown()).catch([]))
  .transform((list) => list.flatMap((e) => PushAction.safeParse(e).data ?? []));

const PushSubject = z
  .union([z.string().transform(jsonOrNull), z.unknown()])
  .pipe(
    z
      .object({ kind: z.string().nonempty(), id: z.string().nonempty() })
      .optional()
      .catch(undefined),
  );

export const PushData = z.object({
  id: z.string().nonempty().optional().catch(undefined),
  subject: PushSubject.catch(undefined),
  link: z.string().nonempty().optional().catch(undefined),
  category: z.string().nonempty().optional().catch(undefined),
  actions: PushActions.catch([]),
});
export type PushData = z.infer<typeof PushData>;

/** Read our payload off a notification, whatever shape the platform wrapped it in. */
export function pushData(notification: Notifications.Notification): PushData {
  const parsed = PushData.safeParse(notification.request.content.data ?? {});
  // A push that does not parse is still a tap the reader made: fall back to an
  // empty payload, which opens the app, rather than dropping the tap entirely.
  return parsed.success ? parsed.data : { actions: [] };
}

const REVIEW_HREF = /^\/api\/requests\/[\w-]+\/(?:approve|deny)$/;
const MODULE_HREF = /^\/api\/module\/[\w.~-]+(?:\/[\w.~-]+)+$/;
const DOT_SEGMENT = /\/\.+(?:\/|$)/;

function isOneTap(action: NotificationAction): boolean {
  const method = action.method ?? 'POST';
  if (action.kind !== 'api' || method.toUpperCase() !== 'POST' || DOT_SEGMENT.test(action.href)) {
    return false;
  }
  return REVIEW_HREF.test(action.href) || MODULE_HREF.test(action.href);
}

function jsonOrNull(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function listedRow(
  client: KromaClient,
  id: string | undefined,
): Promise<Notification | undefined> {
  if (!id) {
    return undefined;
  }
  try {
    const { notifications } = await client.notifications.list();
    return notifications.find((n) => n.id === id);
  } catch {
    return undefined;
  }
}

function tappedAction(
  row: Notification,
  data: PushData,
  tapped: string,
): NotificationAction | undefined {
  if (!data.actions.some((a) => a.id === tapped)) {
    return undefined;
  }
  return row.actions.find((a) => a.id === tapped);
}

async function ranInBackground(
  client: KromaClient,
  row: Notification,
  action: NotificationAction | undefined,
): Promise<boolean> {
  if (!action || !isOneTap(action)) {
    return false;
  }
  try {
    await client.notifications.runAction(action);
    await client.notifications.interacted(row.id).catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

/**
 * Act on a tap. Returns where to go, or `null` when the tap needs no
 * navigation: an action that ran in the background, or a push that points
 * nowhere. A tap opens what the same notification opens in the inbox, read off
 * the row the signed-in server lists, or off the push itself when that row is
 * not listed or points nowhere.
 * A button runs the action the server lists under the same id on that row,
 * never the one the push carries, and only when it POSTs to a request review or
 * to a route under `/api/module/`; any other button opens the app instead.
 */
export async function handleTap(
  response: Notifications.NotificationResponse,
  client: KromaClient,
): Promise<AdminDestination | null> {
  const data = pushData(response.notification);
  const row = await listedRow(client, data.id);
  if (
    row &&
    (await ranInBackground(client, row, tappedAction(row, data, response.actionIdentifier)))
  ) {
    return null;
  }
  const path =
    (row && notificationPath(row)) ?? notificationLink({ subject: data.subject, link: data.link });
  return path === undefined ? null : pathDestination(path, client.baseUrl, NO_MODULE_PAGES);
}

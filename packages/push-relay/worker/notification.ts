/** The two payloads a validated notification becomes; in the clear they mirror
 * `kroma-push`'s `apns.rs` and `fcm.rs` field for field. */

import type { ClearNotification, Notification, SealedNotification } from './schemas';

export type { Action, Notification, Subject, Urgency } from './schemas';

/** The Apple payload. `mutable-content` lets the app's Notification Service
 * Extension open a sealed notification and attach a picture. iOS shows a sealed
 * one as it came when the extension could not run, so it says that something is
 * new, in the phone's language. `loc-key` names a text the app holds, and reads
 * well by itself for a build that does not hold it yet. */
export function apnsPayload(n: Notification): Record<string, unknown> {
  return 'sealed' in n ? sealedApnsPayload(n) : clearApnsPayload(n);
}

function sealedApnsPayload(n: SealedNotification): Record<string, unknown> {
  const alert = { title: 'KROMA', 'loc-key': 'New notification' };
  const aps = { alert, sound: 'default', 'mutable-content': 1 };
  return { aps, id: n.id, sealed: n.sealed };
}

function clearApnsPayload(n: ClearNotification): Record<string, unknown> {
  const aps: Record<string, unknown> = {
    alert: { title: n.title, body: n.body },
    sound: 'default',
    'mutable-content': 1,
  };
  if (n.category) {
    aps.category = n.category;
  }
  if (n.threadId) {
    aps['thread-id'] = n.threadId;
  }

  const payload: Record<string, unknown> = { aps, id: n.id };
  if (n.subject) {
    payload.subject = n.subject;
  }
  if (n.link) {
    payload.link = n.link;
  }
  if (n.imageUrl) {
    payload.imageUrl = n.imageUrl;
  }
  if (n.actions.length) {
    payload.actions = n.actions;
  }
  return payload;
}

const CHANNELS: ReadonlySet<string> = new Set(['request_review', 'media_available']);

function channelOf(category: string | undefined): string {
  return category && CHANNELS.has(category) ? category : 'default';
}

// `data` is the only part that survives both the foreground and background
// delivery paths, so everything the app needs on tap rides there.
function fcmData(n: ClearNotification): Record<string, string> {
  const data: Record<string, string> = { id: n.id };
  if (n.subject) {
    data.subject = JSON.stringify(n.subject);
  }
  if (n.link) {
    data.link = n.link;
  }
  if (n.category) {
    data.category = n.category;
  }
  if (n.actions.length) {
    // Every `data` value must be a string on FCM, so the list travels encoded.
    data.actions = JSON.stringify(n.actions);
  }
  return data;
}

type Priority = 'normal' | 'high';

function buttonsMessage(
  n: ClearNotification & { category: string },
  token: string,
  priority: Priority,
) {
  const shown = { title: n.title, message: n.body, categoryId: n.category };
  const data = { ...fcmData(n), ...shown, channelId: channelOf(n.category) };
  return { message: { token, data, android: { priority } } };
}

function shadeMessage(n: ClearNotification, token: string, priority: Priority) {
  const notification: Record<string, unknown> = { title: n.title, body: n.body };
  if (n.imageUrl) {
    notification.image = n.imageUrl;
  }
  const android: Record<string, unknown> = {
    priority,
    notification: {
      // Android 8+ requires a channel; the app creates one per category it knows.
      channel_id: channelOf(n.category),
      // No `click_action`: it names an intent action an activity must declare an
      // <intent-filter> for, and the app declares none, so a tap resolves to
      // nothing. Absent, Firebase builds the content intent from the launcher
      // activity, which `expo-notifications` hands to the router.
      // `threadId` is deliberately NOT mapped onto `tag` or `collapse_key`: on
      // Android `tag` REPLACES the shade entry and `collapse_key` keeps only the
      // most recent, so four episodes would arrive as one. Grouping on Android
      // is the client's job (a group key on the channel).
    },
  };
  return { message: { token, notification, data: fcmData(n), android } };
}

/** The Firebase message. A notification with buttons travels as data only, so
 * Android hands it to the app, which draws it with the buttons its category
 * registered; a `notification` message in the background is drawn by the
 * system with none. That message has no picture: the app reads one only off
 * `notification`. A sealed one is data only too, for the app to open. */
export function fcmMessage(n: Notification, deviceToken: string): Record<string, unknown> {
  const priority = n.urgency === 'low' ? 'normal' : 'high';
  if ('sealed' in n) {
    const data = { id: n.id, sealed: n.sealed };
    return { message: { token: deviceToken, data, android: { priority } } };
  }
  return n.category && n.actions.length
    ? buttonsMessage({ ...n, category: n.category }, deviceToken, priority)
    : shadeMessage(n, deviceToken, priority);
}

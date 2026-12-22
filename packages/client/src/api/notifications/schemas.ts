import { z } from 'zod';
import { UserId } from '../accounts';
import { NotificationId } from './ids';

export const NotificationCategory = z.enum(['requests', 'media', 'reports', 'downloads', 'system']);
export type NotificationCategory = z.infer<typeof NotificationCategory>;

/** The events the server names today. It owns this vocabulary and grows it, so
 * the wire field is an open string: a client built before an addition must still
 * render the row. */
export const KnownNotificationEvent = z.enum([
  'request.submitted',
  'request.approved',
  'request.denied',
  'request.available',
  'media.added',
  'media.episode',
  'together.invited',
  'report.submitted',
  'report.resolved',
  'report.dismissed',
  'download.imported',
  'download.failed',
  'download.ready',
  'system.job.failed',
  'system.disk.low',
  'system.join.requested',
  'system.test',
  'custom',
]);

export type KnownNotificationEvent = z.infer<typeof KnownNotificationEvent>;
export const KNOWN_NOTIFICATION_EVENTS = KnownNotificationEvent.options;

/** A known event, or any string a newer server sends. */
export type NotificationEvent = KnownNotificationEvent | (string & {});

/** `link` navigates to an in-app route; `api` calls the server from the row. */
export const ActionKind = z.enum(['link', 'api']);
export type ActionKind = z.infer<typeof ActionKind>;

export const ActionStyle = z.enum(['default', 'primary', 'danger']);
export type ActionStyle = z.infer<typeof ActionStyle>;

/** The verbs the server names today. A phone shows banner buttons only from
 * sets it registered at launch, one per run of one or two of these
 * (`kroma.join.later`), each button named by its verb. The wire field is an open
 * string: a verb added later still renders in the inbox with its label. */
export const KnownActionVerb = z.enum([
  'open',
  'watch',
  'join',
  'accept',
  'approve',
  'retry',
  'decline',
  'deny',
  'later',
  'dismiss',
]);
export type KnownActionVerb = z.infer<typeof KnownActionVerb>;
export const KNOWN_ACTION_VERBS = KnownActionVerb.options;

export const NotificationAction = z.object({
  id: z.string(),
  label: z.string(),
  kind: ActionKind,
  href: z.string(),
  method: z.string().optional(),
  style: ActionStyle.default('default'),
  /** What the button says it does, when it is one of the common verbs. */
  verb: z.string().optional(),
});
export type NotificationAction = z.infer<typeof NotificationAction>;

/** How loudly a row may break in: `passive` without a sound, `active` as a
 * banner, `time_sensitive` through a phone's focus modes and over what a
 * television plays. An absent level, or one this client does not know, is
 * `active`. */
export const Interruption = z.enum(['passive', 'active', 'time_sensitive']);
export type Interruption = z.infer<typeof Interruption>;

/** The core names `request`, `movie`, `show`, `episode`, `report` and `job`; a
 * module names its own as `<module id>/<local name>`. The field is an open
 * string, so a client routes what it knows and falls back to `link` otherwise. */
export const KnownSubjectKind = z.enum(['request', 'movie', 'show', 'episode', 'report', 'job']);
export type KnownSubjectKind = z.infer<typeof KnownSubjectKind>;

/** What a notification is about. */
export const NotificationSubject = z.object({ kind: z.string(), id: z.string() });
export type NotificationSubject = z.infer<typeof NotificationSubject>;

/** Who caused the event, as their account reads now rather than when the row
 * was written. Absent for anything the server did on its own. */
export const NotificationActor = z.object({
  id: UserId,
  name: z.string(),
  avatarUrl: z.string().optional(),
});
export type NotificationActor = z.infer<typeof NotificationActor>;

export const Notification = z.object({
  id: NotificationId,
  category: NotificationCategory,
  event: z.string(),
  title: z.string(),
  body: z.string(),
  subject: NotificationSubject.optional(),
  actor: NotificationActor.optional(),
  /** The event's own facts, parsed per event by `notificationData`: an event
   * this client does not know keeps its object unread. */
  data: z.record(z.string(), z.unknown()).optional(),
  link: z.string().optional(),
  imageUrl: z.string().optional(),
  actions: z.array(NotificationAction).default([]),
  read: z.boolean(),
  /** Set once the subject no longer needs anyone. A settled row carries no
   * actions and says who settled it. */
  resolved: z.boolean().default(false),
  resolvedBy: NotificationActor.optional(),
  /** When the row stops asking anything, in epoch milliseconds. Past it the
   * server reads the row settled and refuses a press. */
  expiresAt: z.number().optional(),
  interruption: Interruption.optional().catch(undefined),
  /** Emissions this row stands for. A server built before folding sends none,
   * which reads as the `1` an unfolded row has. */
  count: z.number().default(1),
  createdAt: z.number(),
  /** The latest emission. With `createdAt` it gives the span a folded row
   * reads as; absent, it is `createdAt`. */
  updatedAt: z.number().optional(),
  /** What a repeat of this row collapses onto on a device. */
  groupKey: z.string().optional(),
});
export type Notification = z.infer<typeof Notification>;

/** What the inbox's counts are after any change. `unseen` is what the bell
 * badge counts; a server from before it existed sends `unread` alone, which
 * stands in for it. */
export const InboxCounts = z
  .object({ unread: z.number(), unseen: z.number().optional() })
  .transform((v) => ({ unread: v.unread, unseen: v.unseen ?? v.unread }));
export type InboxCounts = z.infer<typeof InboxCounts>;

/** What a press answers: where a `link` button goes, `null` for an `api` one
 * the server ran, and the counts it leaves, since a pressed row is read. */
export const PressAnswer = z
  .object({ href: z.string().nullable(), unread: z.number(), unseen: z.number() })
  .transform((v) => ({ href: v.href ?? undefined, unread: v.unread, unseen: v.unseen }));
export type PressAnswer = z.infer<typeof PressAnswer>;

/** `GET /api/notifications`: the inbox, or with `archived` the rows put away,
 * plus the counts. `canArchive` is whether the server keeps an archive at all;
 * one from before it sends no `unseen`, ignores `archived`, and only deletes. */
export const NotificationsView = z
  .object({
    notifications: z.array(Notification),
    unread: z.number(),
    unseen: z.number().optional(),
  })
  .transform((v) => ({ ...v, unseen: v.unseen ?? v.unread, canArchive: v.unseen !== undefined }));
export type NotificationsView = z.infer<typeof NotificationsView>;

export const CategoryPref = z.object({
  category: NotificationCategory,
  inApp: z.boolean(),
  push: z.boolean(),
});
export type CategoryPref = z.infer<typeof CategoryPref>;

/** One kind of notification in the matrix, labelled in the reader's language.
 * Its switches are its own where the reader chose and its category's elsewhere,
 * so a kind nobody touched moves with its category. `type` is a core event
 * (`system.job.failed`) or a type a module declared
 * (`tv.kroma.torrents/download.completed`). */
export const TypePref = z.object({
  type: z.string(),
  category: NotificationCategory,
  label: z.string(),
  inApp: z.boolean(),
  push: z.boolean(),
});
export type TypePref = z.infer<typeof TypePref>;

/** `GET /api/notifications/prefs`, and what a `PUT` answers. A server built
 * before per-type choice sends no `types`. */
export const NotificationPrefs = z.object({
  categories: z.array(CategoryPref),
  types: z.array(TypePref).default([]),
});
export type NotificationPrefs = z.infer<typeof NotificationPrefs>;

/** The switches a reader set on one kind. A switch set back to what its
 * category gives follows the category again. */
export const TypeSwitches = TypePref.pick({ type: true, inApp: true, push: true });
export type TypeSwitches = z.infer<typeof TypeSwitches>;

/** `PUT /api/notifications/prefs`: only what changed. */
export const PrefsUpdate = z.object({
  categories: z.array(CategoryPref).optional(),
  types: z.array(TypeSwitches).optional(),
});
export type PrefsUpdate = z.infer<typeof PrefsUpdate>;

/**
 * How a push subscription reaches its device. `webpush` signs with the server's
 * own VAPID key; `relay` carries a push.kroma.tv grant instead of a device token,
 * because Apple and Google only accept credentials issued to the app's publisher;
 * `apns` / `fcm` carry a raw device token and need those publisher credentials.
 */
export const PushTransport = z.enum(['webpush', 'relay', 'apns', 'fcm']);
export type PushTransport = z.infer<typeof PushTransport>;

/** What became of one attempt to reach a device. `skipped_muted` is the reader's
 * own preference, `throttled` a group that pushed too recently, `gone` an
 * endpoint the push service has retired. */
export const DeliveryStatus = z.enum(['sent', 'failed', 'skipped_muted', 'throttled', 'gone']);
export type DeliveryStatus = z.infer<typeof DeliveryStatus>;

export const DeliveryAccount = z.object({ id: z.string(), username: z.string() });
export type DeliveryAccount = z.infer<typeof DeliveryAccount>;

/** One push attempt. It names the device, never its address: the endpoint, the
 * device token and the relay grant stay on the server. `account` is present
 * only in the admin's view, and `error` only when a transport refused. */
export const NotificationDelivery = z.object({
  id: z.string(),
  notificationId: z.string().optional(),
  deviceId: z.string().optional(),
  device: z.string().optional(),
  transport: PushTransport,
  status: DeliveryStatus,
  error: z.string().optional(),
  account: DeliveryAccount.optional(),
  createdAt: z.number(),
});
export type NotificationDelivery = z.infer<typeof NotificationDelivery>;

/** `GET /api/notifications/deliveries` and `GET /api/admin/notifications/deliveries`. */
export const DeliveriesView = z.object({ deliveries: z.array(NotificationDelivery) });
export type DeliveriesView = z.infer<typeof DeliveriesView>;

/** `POST /api/push/subscribe`. Web Push sends `endpoint` plus both keys; the
 * native transports send the device token (or relay grant) as `endpoint` and
 * omit the keys. `sealOffer` is this device's half of a key agreement
 * (`@kromatv/seal/offer`), after which the server seals every push to it. */
export const SubscribeBody = z.object({
  transport: PushTransport,
  endpoint: z.string(),
  p256dh: z.string().optional(),
  auth: z.string().optional(),
  device: z.string().optional(),
  sealOffer: z.string().optional(),
});
export type SubscribeBody = z.infer<typeof SubscribeBody>;

/** `POST /api/push/seal`: a new key for an endpoint already registered, or none. */
export const SealBody = SubscribeBody.pick({ endpoint: true, sealOffer: true });
export type SealBody = z.infer<typeof SealBody>;

/** The server's half of the key agreement, when it was sent an offer. One that
 * agreed on nothing, or is from before it could, answers no body. */
export const SealAnswer = z.object({ sealAnswer: z.string().optional() }).default({});
export type SealAnswer = z.infer<typeof SealAnswer>;

/** Who the console is addressing when it sends a notification by hand. */
export const NotificationTarget = z.enum(['me', 'admins', 'everyone']);
export type NotificationTarget = z.infer<typeof NotificationTarget>;

/** `POST /api/admin/notifications` body: either a core `event` to sample or
 * hand-written text; a `title` wins. */
export const SendNotificationBody = Notification.pick({
  title: true,
  body: true,
  category: true,
  link: true,
  imageUrl: true,
})
  .exactPartial()
  .extend({ event: z.string().optional(), target: NotificationTarget.optional() });
export type SendNotificationBody = z.infer<typeof SendNotificationBody>;

/** One image previously uploaded for a notification. `uploadedAt` is epoch
 * milliseconds of the stored file's mtime. */
export const NotificationImage = z.object({
  name: z.string(),
  url: z.string(),
  uploadedAt: z.number(),
  bytes: z.number(),
});
export type NotificationImage = z.infer<typeof NotificationImage>;

/** `GET /api/admin/notifications/images` newest first, capped server-side. */
export const NotificationImages = z.object({ images: z.array(NotificationImage) });
export type NotificationImages = z.infer<typeof NotificationImages>;

// KROMA service worker: the half of Web Push that runs when the app is closed.
import * as z from 'zod/mini';
import { b64url, openKept } from '@kromatv/seal';
import { pushKeys } from './shared/lib/device/push-keys';
import { PRESS_MESSAGE, type PressTab, pressButton } from './shared/lib/device/push-press';

// lib.webworker types `self` as the generic WorkerGlobalScope, which has no
// clients/registration/skipWaiting. Narrowing it here is the standard idiom.
declare const self: ServiceWorkerGlobalScope;

// Take over as soon as an updated worker is installed rather than waiting for
// every tab to close: a stale worker showing the old notification format is
// worse than a momentary swap.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Every field degrades on its own rather than failing the whole payload: a
// push that shows nothing breaches the "must be user-visible" rule that gets
// a site's push permission revoked. `catch` is what buys that: absent, wrong
// type and empty all land on `undefined`, and the caller's fallback takes over.
const text = z.catch(z.optional(z.string().check(z.minLength(1))), undefined);

const Action = z.object({
  id: z.catch(z.string(), ''),
  label: z.catch(z.string(), ''),
  kind: z.catch(z.optional(z.enum(['link', 'api'])), undefined),
  href: text,
  method: text,
});

const actions = z.catch(z.array(Action), []);

const Payload = z.object({
  title: text,
  body: text,
  imageUrl: text,
  link: text,
  id: text,
  groupKey: text,
  actions,
});

const Sealed = z.object({ sealed: z.string() });

const NotificationData = z.pick(Payload, { id: true, link: true, actions: true });

const TAKEN_MS = 1500;

const EMPTY = Payload.parse({});

// Three fields lib.dom omits because they are only specified for persistent
// (service-worker) notifications, which is exactly what these are: `image` is
// the big-picture poster, `renotify` re-alerts when a `tag` replaces an
// existing notification instead of swapping it silently, and `actions` is the
// buttons. Engines that lack them ignore them.
interface KromaNotificationOptions extends NotificationOptions {
  image?: string;
  renotify?: boolean;
  actions?: { action: string; title: string; icon?: string }[];
}

async function unsealed(message: unknown): Promise<unknown> {
  const { success, data } = Sealed.safeParse(message);
  if (!success) {
    return message;
  }
  return JSON.parse(String(await openKept(await pushKeys.read(), data.sealed)));
}

async function payloadOf(event: PushEvent) {
  try {
    return Payload.safeParse(await unsealed(event.data?.json())).data ?? EMPTY;
  } catch {
    // Browsers may strip the body under storage pressure, and a sealed one may
    // name a key this browser no longer has; still show something.
    return EMPTY;
  }
}

async function show(event: PushEvent): Promise<void> {
  const data = await payloadOf(event);
  const options: KromaNotificationOptions = {
    body: data.body ?? '',
    icon: '/apple-touch-icon.png',
    badge: '/favicon-32.png',
    image: data.imageUrl,
    // Collapse a repeat, and a retried delivery, instead of stacking them.
    tag: data.groupKey ?? data.id,
    renotify: Boolean(data.groupKey ?? data.id),
    data: { id: data.id, link: data.link, actions: data.actions },
    // Chrome shows at most two; the server orders them most-useful-first.
    actions: data.actions.slice(0, 2).map((a) => ({ action: a.id, title: a.label })),
  };
  await self.registration.showNotification(data.title ?? 'KROMA', options);
}

self.addEventListener('push', (event) => event.waitUntil(show(event)));

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const clicked = NotificationData.safeParse(event.notification.data).data;
  // Guarded on `event.action`: a body click passes `''`, which would otherwise
  // match an action whose id failed validation and caught to `''`.
  const chosen = event.action ? clicked?.actions.find((a) => a.id === event.action) : undefined;
  event.waitUntil(
    chosen && clicked
      ? pressButton({ button: chosen, row: clicked }, PRESS_ROUTES)
      : openApp(clicked?.link ?? '/'),
  );
});

// Every url in the payload is resolved against this origin and rejected if it
// leaves it: a notification is opened long after the push that carried it was
// trusted.
function sameOriginUrl(path: string): string | null {
  try {
    const url = new URL(path, self.location.origin);
    return url.origin === self.location.origin ? url.href : null;
  } catch {
    return null;
  }
}

async function ownTab(): Promise<PressTab | undefined> {
  const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return open.find((client) => new URL(client.url).origin === self.location.origin);
}

function handOver(tab: PressTab, id: string, action: string): Promise<boolean> {
  const channel = new MessageChannel();
  return new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), TAKEN_MS);
    channel.port1.addEventListener('message', () => {
      clearTimeout(timer);
      resolve(true);
    });
    channel.port1.start();
    tab.postMessage({ type: PRESS_MESSAGE, id, action }, [channel.port2]);
  }).finally(() => channel.port1.close());
}

async function openApp(path: string) {
  const url = sameOriginUrl(path) ?? self.location.origin;
  const existing = await ownTab();
  if (!existing) {
    await self.clients.openWindow(url);
    return;
  }
  await existing.focus();
  try {
    await existing.navigate(url);
  } catch {
    // Cross-origin or unsupported: the focus alone is still useful.
  }
}

const PRESS_ROUTES = { origin: self.location.origin, ownTab, handOver, openApp };

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const subscription = event.newSubscription;
      // `getKey` is optional-called: an older engine may hand back a
      // subscription object that does not implement it at all.
      const p256dh = subscription?.getKey?.('p256dh');
      const auth = subscription?.getKey?.('auth');
      if (!subscription || !p256dh || !auth) {
        return;
      }
      await fetch('/api/push/subscribe', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          transport: 'webpush',
          endpoint: subscription.endpoint,
          p256dh: b64url(p256dh),
          auth: b64url(auth),
        }),
      });
    })(),
  );
});

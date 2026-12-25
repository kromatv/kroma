// KROMA service worker: the app's document, kept for a server that is far away,
// and the half of Web Push that runs when the app is closed.
import { b64url } from '@kromatv/seal';
import {
  answerAsset,
  answerPage,
  fetchShell,
  isAppAsset,
  isAppPage,
  learnShell,
} from './shared/lib/device/app-shell';
import { pushKeys } from './shared/lib/device/push-keys';
import { noticeOf, PushRow } from './shared/lib/device/push-notice';
import { PRESS_MESSAGE, type PressTab, pressButton } from './shared/lib/device/push-press';

// lib.webworker types `self` as the generic WorkerGlobalScope, which has no
// clients/registration/skipWaiting. Narrowing it here is the standard idiom.
declare const self: ServiceWorkerGlobalScope;

declare const UNOPENED_PUSH: Readonly<Record<string, string>>;

// Take over as soon as an updated worker is installed rather than waiting for
// every tab to close: a stale worker showing the old notification format is
// worse than a momentary swap.
self.addEventListener('install', (event) => {
  void self.skipWaiting();
  event.waitUntil(fetchShell().catch(() => undefined));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([self.clients.claim(), self.registration.navigationPreload?.enable()]),
  );
});

async function askedFor(event: FetchEvent): Promise<Response> {
  const early: unknown = await event.preloadResponse;
  return early instanceof Response ? early : fetch(event.request);
}

self.addEventListener('fetch', (event) => {
  const { origin } = self.location;
  if (isAppPage(event.request, origin)) {
    const asked = askedFor(event);
    event.waitUntil(learnShell(asked.then((answer) => answer.clone())).catch(() => undefined));
    event.respondWith(answerPage(asked));
  } else if (isAppAsset(event.request, origin)) {
    event.respondWith(answerAsset(event.request));
  }
});

const TAKEN_MS = 1500;

async function show(event: PushEvent): Promise<void> {
  const { title, options } = await noticeOf(event.data, pushKeys, UNOPENED_PUSH);
  await self.registration.showNotification(title, options);
}

self.addEventListener('push', (event) => event.waitUntil(show(event)));

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const clicked = PushRow.safeParse(event.notification.data).data;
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

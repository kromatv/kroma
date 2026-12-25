import type {
  PushBlocker,
  PushCapability,
  PushSealing,
  PushSubscribeContext,
  SubscribeBody,
} from '@kromatv/client/notifications';
import { deviceInfo } from '@kromatv/core';
import { b64url, createSealing, fromB64url } from '@kromatv/seal';
import { registerWorker } from '#web/shared/lib/device/app-worker';
import { pushKeys } from '#web/shared/lib/device/push-keys';

function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    // iOS Safari's own flag for a home-screen install.
    (navigator as { standalone?: boolean }).standalone === true
  );
}

function supported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window;
}

/** `null` means push is available here. */
export function pushBlocker(): PushBlocker | null {
  if (typeof window === 'undefined') {
    return 'unsupported';
  }
  // Service workers need a secure context: localhost qualifies, a LAN address over http does not.
  if (!window.isSecureContext) {
    return 'insecure';
  }
  if (!supported()) {
    // iOS has PushManager in a home-screen install only.
    return isIos() && !isStandalone() ? 'needs-install' : 'unsupported';
  }
  return globalThis.Notification?.permission === 'denied' ? 'denied' : null;
}

const kept = createSealing({ channel: 'push', ...pushKeys });

const sealing: PushSealing = {
  ...kept,
  // The worker installed here may be too old to open a sealed push.
  async offer() {
    const registration = await navigator.serviceWorker.getRegistration('/');
    await registration?.update();
    return kept.offer();
  },
};

export const webPush: PushCapability = {
  sealing,

  blocker() {
    return Promise.resolve(pushBlocker());
  },

  async subscribe({ applicationServerKey }: PushSubscribeContext): Promise<SubscribeBody> {
    // Asked in the reader's click: a prompt at page load gets denied for good.
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      throw new Error('denied');
    }

    const registration = await registerWorker();
    // Subscribing again with another applicationServerKey throws.
    const existing = await registration.pushManager.getSubscription();
    if (existing) {
      await existing.unsubscribe();
    }

    const subscription = await registration.pushManager.subscribe({
      // A push that isn't shown to the user gets the site's permission revoked.
      userVisibleOnly: true,
      applicationServerKey: fromB64url(applicationServerKey),
    });

    return {
      transport: 'webpush',
      endpoint: subscription.endpoint,
      p256dh: keyOf(subscription, 'p256dh'),
      auth: keyOf(subscription, 'auth'),
      device: deviceInfo(navigator.userAgent, 'Browser').label,
    };
  },

  async endpoint() {
    if (pushBlocker()) {
      return null;
    }
    const registration = await navigator.serviceWorker.getRegistration('/');
    const subscription = await registration?.pushManager.getSubscription();
    return subscription?.endpoint ?? null;
  },

  async unsubscribe() {
    const registration = await navigator.serviceWorker.getRegistration('/');
    const subscription = await registration?.pushManager.getSubscription();
    await subscription?.unsubscribe();
  },
};

function keyOf(subscription: PushSubscription, name: 'p256dh' | 'auth'): string {
  const raw = subscription.getKey(name);
  if (!raw) {
    throw new Error('unsupported');
  }
  return b64url(new Uint8Array(raw));
}

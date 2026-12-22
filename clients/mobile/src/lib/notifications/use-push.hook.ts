// Mounted at the root: how an arriving push behaves and where a tap routes.
// Must survive a build with no native push module (see `./native`): nothing
// here imports `expo-notifications` at module scope.

import type { KromaClient } from '@kromatv/client';
import { registerPush, sealPush } from '@kromatv/client/notifications';
import type * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { deviceLabel } from '#mobile/lib/device';
import { useT } from '#mobile/lib/i18n';
import { openDestination } from '#mobile/lib/modules/use-follow-path.hook';
import { useSession } from '#mobile/lib/session';

import { push as loadPush } from './native';
import { nativePush, registerAndroidChannels, registerCategories } from './push';
import { refreshGrant } from './relay';
import { handleTap } from './taps';

/**
 * Keeps category/channel labels registered with iOS/Android in step with the
 * app language: the OS keeps whatever text they were last registered with, so a
 * language change needs a re-registration to reach the lock screen.
 */
export function usePushLabels(): void {
  const t = useT();
  useEffect(() => {
    void registerCategories(t);
    void registerAndroidChannels(t);
  }, [t]);
}

/**
 * Keeps this device's registration current: re-mints its relay grant before it
 * expires, and seals the pushes of one made before the app or its server could.
 * Only the app can replace a grant: the server holds a sealed blob with no idea
 * which device is behind it. Only runs when a grant already exists; failures are
 * silent since the existing registration keeps working.
 */
export function usePushUpkeep(): void {
  const { status, client } = useSession();
  const signedIn = status === 'signedIn';

  useEffect(() => {
    if (!signedIn || !client) {
      return undefined;
    }
    let cancelled = false;
    // Best effort: the already-registered grant still works.
    void keepCurrent(client, () => cancelled).catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [signedIn, client]);
}

async function keepCurrent(client: KromaClient, isGone: () => boolean): Promise<void> {
  const refreshed = await refreshGrant();
  if (isGone()) {
    return;
  }
  if (!refreshed) {
    await sealPush(nativePush, client);
    return;
  }
  await registerPush(
    { transport: 'relay', endpoint: refreshed.grant, device: deviceLabel() },
    { client, sealing: nativePush.sealing },
  );
  await refreshed.commit();
  // Subscriptions key on the endpoint, so the new grant is a new row. The old
  // one won't expire for weeks, so it must be retired here or every notification
  // arrives twice. A duplicate is better than a lost registration.
  await client.notifications.push.unsubscribe(refreshed.previous).catch(() => undefined);
}

/** Routes taps on pushes, covering both a live tap and the tap that
 * cold-started the app. */
export function usePushTaps(): void {
  const coldStartConsumed = useRef(false);
  const { status, client } = useSession();
  const router = useRouter();
  const signedIn = status === 'signedIn';

  useEffect(() => {
    if (!signedIn || !client) {
      return undefined;
    }
    let cancelled = false;
    let subscription: { remove(): void } | undefined;

    void (async () => {
      const push = loadPush();
      // No native push in this build: the in-app centre still works.
      if (!push || cancelled) {
        return;
      }

      // Banner only, no sound: the app is already in hand.
      push.setNotificationHandler({
        handleNotification: () =>
          Promise.resolve({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: false,
            shouldSetBadge: true,
          }),
      });

      const go = async (response: Notifications.NotificationResponse) => {
        const destination = await handleTap(response, client);
        // Guards a sign-out landing between the await and the push.
        if (destination && !cancelled) {
          openDestination(router, destination);
        }
      };

      // `getLastNotificationResponse` is STICKY for the life of the JS context,
      // and this effect re-runs on a profile switch; without this guard the
      // launch tap would replay under the new account.
      if (!coldStartConsumed.current) {
        coldStartConsumed.current = true;
        const initial = push.getLastNotificationResponse();
        if (initial && !cancelled) {
          // Consume the native response as well: a root remount must not replay
          // an action under a different account.
          try {
            push.clearLastNotificationResponse();
          } catch {
            // Older native binaries may not expose the clearing capability.
          }
          await go(initial);
        }
      }
      if (cancelled) {
        return;
      }

      subscription = push.addNotificationResponseReceivedListener((response) => {
        void go(response);
      });
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [signedIn, client, router]);
}

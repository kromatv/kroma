import type { KromaClient } from '@kromatv/client';
import type { NotificationResponse } from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import type { AdminDestination } from '#mobile/lib/admin-routes';
import { openDestination } from '#mobile/lib/modules/use-follow-path.hook';
import { useSession } from '#mobile/lib/session';
import { push as loadPush } from './native';
import { handleTap } from './taps';

type PushModule = NonNullable<ReturnType<typeof loadPush>>;

function showBannersWithoutSound(push: PushModule): void {
  push.setNotificationHandler({
    handleNotification: () =>
      Promise.resolve({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: true,
      }),
  });
}

// The system keeps the tap that launched the app for the life of the JavaScript
// context: a root mounted again must not run its action under another account.
function takeLaunchTap(push: PushModule): NotificationResponse | null {
  const tap = push.getLastNotificationResponse();
  if (!tap) {
    return null;
  }
  try {
    push.clearLastNotificationResponse();
  } catch {
    return tap;
  }
  return tap;
}

interface TapRoute {
  client: KromaClient;
  launchTap: NotificationResponse | null;
  open: (destination: AdminDestination) => void;
}

function followTaps(push: PushModule, { client, launchTap, open }: TapRoute): () => void {
  let cancelled = false;
  let subscription: { remove: () => void } | undefined;
  const follow = async (tap: NotificationResponse) => {
    const destination = await handleTap(tap, client);
    if (destination && !cancelled) {
      open(destination);
    }
  };
  const listen = async () => {
    if (launchTap) {
      await follow(launchTap);
    }
    if (!cancelled) {
      subscription = push.addNotificationResponseReceivedListener((tap) => {
        void follow(tap);
      });
    }
  };
  void listen();
  return () => {
    cancelled = true;
    subscription?.remove();
  };
}

/** Routes taps on pushes, covering both a live tap and the tap that
 * cold-started the app. Does nothing in a build without native push. */
export function usePushTaps(): void {
  const launchTapTaken = useRef(false);
  const { status, client } = useSession();
  const router = useRouter();
  const signedIn = status === 'signedIn';

  useEffect(() => {
    const push = signedIn ? loadPush() : null;
    if (!push || !client) {
      return undefined;
    }
    showBannersWithoutSound(push);
    const launchTap = launchTapTaken.current ? null : takeLaunchTap(push);
    launchTapTaken.current = true;
    return followTaps(push, {
      client,
      launchTap,
      open: (destination) => openDestination(router, destination),
    });
  }, [signedIn, client, router]);
}

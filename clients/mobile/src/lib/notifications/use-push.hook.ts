import type { KromaClient } from '@kromatv/client';
import { registerPush, sealPush } from '@kromatv/client/notifications';
import { useEffect } from 'react';
import { deviceLabel } from '#mobile/lib/device';
import { useT } from '#mobile/lib/i18n';
import { useSession } from '#mobile/lib/session';

import { nativePush, registerAndroidChannels, registerCategories } from './push';
import { refreshGrant } from './relay';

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

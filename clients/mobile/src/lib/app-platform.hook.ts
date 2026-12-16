import type { AppPlatform } from '@kromatv/app';
import { lanBeacon } from '@kromatv/lan-beacon';
import * as Haptics from 'expo-haptics';
import { useMemo } from 'react';
import { useClientCache } from '#mobile/components/sign-in-hooks';
import { useSession } from '#mobile/lib/session';

const lan = lanBeacon ?? undefined;

function feedback(result: 'granted' | 'refused'): void {
  void Haptics.notificationAsync(
    result === 'granted'
      ? Haptics.NotificationFeedbackType.Success
      : Haptics.NotificationFeedbackType.Warning,
  );
}

/** The phone's answers to what the app's shared screens ask of a shell. An
 *  image resolves against the server the session is on, which on the sign-in
 *  gate is the one being signed into. */
export function useMobileAppPlatform(): AppPlatform {
  const { serverUrl, client } = useSession();
  const clientFor = useClientCache();
  return useMemo(
    () => ({
      imageUrl: (path) => (serverUrl ? clientFor(serverUrl).media.artwork.resolve(path) : null),
      client,
      lan,
      feedback,
    }),
    [serverUrl, clientFor, client],
  );
}

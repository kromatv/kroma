import type { AppPlatform } from '@kromatv/app';
import { useMemo } from 'react';
import { useClientCache } from '#mobile/components/sign-in-hooks';
import { useSession } from '#mobile/lib/session';

/** The phone's answers to what the app's shared screens ask of a shell. An
 *  image resolves against the server the session is on, which on the sign-in
 *  gate is the one being signed into. */
export function useMobileAppPlatform(): AppPlatform {
  const { serverUrl } = useSession();
  const clientFor = useClientCache();
  return useMemo(
    () => ({
      imageUrl: (path) => (serverUrl ? clientFor(serverUrl).media.artwork.resolve(path) : null),
    }),
    [serverUrl, clientFor],
  );
}

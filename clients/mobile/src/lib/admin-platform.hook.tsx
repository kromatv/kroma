import type { AdminPlatform, AdminTarget } from '@kromatv/admin';
import { useRouter } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useMemo } from 'react';
import { View, type ViewProps } from 'react-native';
import { adminDestination } from '#mobile/lib/admin-routes';

function LinkHost(props: AdminTarget & ViewProps) {
  return <View {...props} />;
}

/** The console's links in the app: a press opens the screen, or the server's
 *  web page in the in-app browser. */
export function useMobileAdminPlatform(serverUrl: string): AdminPlatform {
  const router = useRouter();
  return useMemo(
    () => ({
      Link: LinkHost,
      open: (target) => {
        const destination = adminDestination(target, serverUrl);
        if (destination.kind === 'screen') {
          router.push(destination.href);
        } else {
          void openBrowserAsync(destination.url);
        }
      },
    }),
    [router, serverUrl],
  );
}

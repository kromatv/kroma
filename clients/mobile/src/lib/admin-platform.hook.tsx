import type { AdminPlatform, AdminTarget, LinkHandOver } from '@kromatv/admin';
import { useRouter } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useMemo } from 'react';
import { Share, View, type ViewProps } from 'react-native';
import { adminDestination } from '#mobile/lib/admin-routes';
import { pickImage } from '#mobile/lib/pick-image';

function LinkHost(props: AdminTarget & ViewProps) {
  return <View {...props} />;
}

const SHARE: LinkHandOver = {
  kind: 'share',
  run: (text) =>
    Share.share({ message: text }).then(
      (result) => result.action === Share.sharedAction,
      () => false,
    ),
};

/** The console's links in the app: a press opens the screen, or the server's
 *  web page in the in-app browser, a link handed over goes through the share
 *  sheet, and an image comes from the photo library. */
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
      handOver: SHARE,
      origin: serverUrl,
      pickImage: () => pickImage(),
    }),
    [router, serverUrl],
  );
}

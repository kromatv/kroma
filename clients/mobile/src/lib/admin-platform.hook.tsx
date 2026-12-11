import type { AdminPlatform, AdminTarget, LeaveGuardProps, LinkHandOver } from '@kromatv/admin';
import { usePreventRemove, useRouter } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useMemo } from 'react';
import { Share, View, type ViewProps } from 'react-native';
import { adminDestination } from '#mobile/lib/admin-routes';
import { pickFile, pickImage, saveFile } from '#mobile/lib/device-files';

function LinkHost(props: AdminTarget & ViewProps) {
  return <View {...props} />;
}

function ScreenLeaveGuard({ unsaved, ask }: Readonly<LeaveGuardProps>) {
  usePreventRemove(unsaved, ({ repeat }) => {
    void ask().then((leave) => {
      if (leave) {
        repeat();
      }
    });
  });
  return null;
}

function NoModulePanels() {
  return null;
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
 *  web page in the in-app browser, as does a page of another site, a link
 *  handed over goes through the share sheet, an image comes from the photo
 *  library, a file from the system's document picker or into a folder it
 *  picks, and a screen with changes not saved yet is kept until the person
 *  chooses to leave it. The app draws no module frontend yet: a change to the
 *  modules has none to reload, and a module's page shows no panels of its own. */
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
      openPage: (url) => void openBrowserAsync(url),
      handOver: SHARE,
      origin: serverUrl,
      pickImage: () => pickImage(),
      pickFile,
      saveFile,
      LeaveGuard: ScreenLeaveGuard,
      refreshModules: () => Promise.resolve(),
      ModulePanels: NoModulePanels,
    }),
    [router, serverUrl],
  );
}

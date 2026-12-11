import type { AdminPlatform, AdminTarget, LeaveGuardProps, LinkHandOver } from '@kromatv/admin';
import { useModuleHostState } from '@kromatv/module-sdk';
import { usePreventRemove, useRouter } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useMemo } from 'react';
import { Share, View, type ViewProps } from 'react-native';
import { adminDestination } from '#mobile/lib/admin-routes';
import { pickFile, pickImage, saveFile } from '#mobile/lib/device-files';
import { AppModulePanels } from '#mobile/lib/modules/app-module-panels.component';
import { openDestination } from '#mobile/lib/modules/use-follow-path.hook';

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

const SHARE: LinkHandOver = {
  kind: 'share',
  run: (text) =>
    Share.share({ message: text }).then(
      (result) => result.action === Share.sharedAction,
      () => false,
    ),
};

/** The console's links in the app: a press opens the screen, a module's page
 *  in the app's frame, or the server's web page in the in-app browser, as does
 *  a page of another site, a link handed over goes through the share sheet,
 *  an image comes from the photo library, a file from the system's document
 *  picker or into a folder it picks, and a screen with changes not saved yet
 *  is kept until the person chooses to leave it. The module frontends the
 *  `AppModuleHost` above runs reload after a change and draw their settings
 *  panels. */
export function useMobileAdminPlatform(serverUrl: string): AdminPlatform {
  const router = useRouter();
  const { refresh } = useModuleHostState();
  return useMemo(
    () => ({
      Link: LinkHost,
      open: (target) => openDestination(router, adminDestination(target, serverUrl)),
      openPage: (url) => void openBrowserAsync(url),
      handOver: SHARE,
      origin: serverUrl,
      pickImage: () => pickImage(),
      pickFile,
      saveFile,
      LeaveGuard: ScreenLeaveGuard,
      refreshModules: refresh,
      ModulePanels: AppModulePanels,
    }),
    [router, serverUrl, refresh],
  );
}

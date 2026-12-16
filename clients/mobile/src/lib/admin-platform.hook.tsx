import {
  type AdminPlatform,
  type AdminTarget,
  type CurrentProps,
  type LeaveGuardProps,
  type LinkHandOver,
  pathShows,
} from '@kromatv/admin';
import { useModuleHostState } from '@kromatv/module-sdk';
import { usePathname, usePreventRemove, useRouter } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useMemo } from 'react';
import { Share, View, type ViewProps } from 'react-native';
import {
  type AdminDestination,
  adminDestination,
  CONSOLE_INDEX,
  screenOf,
  shownScreen,
} from '#mobile/lib/admin-routes';
import { useConsoleLayout } from '#mobile/lib/console-layout';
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

function ScreenCurrent({ link: { exact, ...target }, children }: Readonly<CurrentProps>) {
  const shown = shownScreen(usePathname(), useConsoleLayout());
  const screen = screenOf(target);
  return children(screen !== null && pathShows(shown, { href: screen, exact }));
}

type Router = ReturnType<typeof useRouter>;

function openInPlace(router: Pick<Router, 'dismissTo' | 'push'>, destination: AdminDestination) {
  if (destination.kind === 'screen') {
    router.dismissTo(CONSOLE_INDEX);
  }
  openDestination(router, destination);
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
 *  a page of another site, the screen shown is the page marked current, a
 *  link handed over goes through the share sheet, an image comes from the
 *  photo library, a file from the system's document picker or into a folder
 *  it picks, and a screen with changes not saved yet is kept until the person
 *  chooses to leave it. The module frontends the `AppModuleHost` above runs
 *  reload after a change and draw their settings panels, and the way back of a
 *  page under another is the screen's bar. */
export function useMobileAdminPlatform(serverUrl: string): AdminPlatform {
  const router = useRouter();
  const { refresh } = useModuleHostState();
  return useMemo(
    () => ({
      Link: LinkHost,
      open: (target) => openDestination(router, adminDestination(target, serverUrl)),
      openPage: (url) => void openBrowserAsync(url),
      Current: ScreenCurrent,
      handOver: SHARE,
      origin: serverUrl,
      pickImage: () => pickImage(),
      pickFile,
      saveFile,
      LeaveGuard: ScreenLeaveGuard,
      refreshModules: refresh,
      ModulePanels: AppModulePanels,
      drawsBack: true,
    }),
    [router, serverUrl, refresh],
  );
}

/** The console's services for its sidebar: a page opened from it takes the
 *  place of the page shown, over the console's index, rather than piling on
 *  top of it. */
export function useSidebarAdminPlatform(platform: AdminPlatform, serverUrl: string): AdminPlatform {
  const router = useRouter();
  return useMemo(
    () => ({
      ...platform,
      open: (target) => openInPlace(router, adminDestination(target, serverUrl)),
    }),
    [platform, router, serverUrl],
  );
}

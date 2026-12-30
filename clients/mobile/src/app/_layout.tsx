import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { AppPlatformContext } from '@kromatv/app';
import { useDirectConnection } from '@kromatv/ui';
import { expoGlass } from '@kromatv/ui/expo-glass';
import { expoImageBackend } from '@kromatv/ui/expo-image';
import {
  closeNewestModal,
  configureKit,
  KitProvider,
  readMode,
  styles,
  useSystemGround,
  WindowZoom,
  zoomWindow,
} from '@kromatv/ui/kit';
import { QueryClientProvider } from '@tanstack/react-query';
import { BlurView } from 'expo-blur';
import { useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { type ReactNode, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BrandIntro } from '#mobile/components/brand-intro.component';
import { PhoneCast } from '#mobile/components/cast/phone-cast.component';
import { KitLanguage } from '#mobile/components/kit-language.component';
import { KitSafeInsets } from '#mobile/components/kit-safe-insets.component';
import { RootStack } from '#mobile/components/root-stack.component';
import { PhoneClipsProvider } from '#mobile/components/phone-clips.component';
import { ZoomedSafeArea } from '#mobile/components/zoomed-safe-area.component';
import { APP_ZOOM } from '#mobile/lib/app-zoom';
import { buzz } from '#mobile/lib/buzz';
import { useCrashReports } from '#mobile/lib/crash/crash-reports.hook';
import { keepCrashes } from '#mobile/lib/crash/keep-crashes';
import { stayOpen } from '#mobile/lib/crash/stay-open';
import { MenuSheet } from '#mobile/lib/menu-sheet.component';
import { systemMenu } from '#mobile/lib/system-menu';
import { BrandFilmProvider } from '#mobile/lib/brand-film';
import { useAppTheme } from '#mobile/lib/app-theme.hook';
import { useMobileAppPlatform } from '#mobile/lib/app-platform.hook';
import { createDeviceStore } from '#mobile/lib/device-store';
import { DownloadsProvider, useDownloadAccount } from '#mobile/lib/downloads';
import { useKeepAhead } from '#mobile/lib/downloads/ahead/keep-ahead.hook';
import { I18nProvider } from '#mobile/lib/i18n';
import { SignedOutLinks } from '#mobile/lib/links/signed-out-links.component';
import { useNotificationStream } from '#mobile/lib/notifications';
import { usePushTaps } from '#mobile/lib/notifications/use-push-taps.hook';
import { usePushLabels, usePushUpkeep } from '#mobile/lib/notifications/use-push.hook';
import { useAccountQueries } from '#mobile/lib/offline/account-queries.hook';
import { useKitFonts } from '#mobile/lib/kit-fonts.hook';
import { useOfflineOwner } from '#mobile/lib/offline/app-entry';
import { useBackOnScreen } from '#mobile/lib/back-on-screen.hook';
import { useKeepUser } from '#mobile/lib/offline/kept-user';
import { OfflineProvider } from '#mobile/lib/offline/offline';
import { artVault } from '#mobile/lib/offline/phone-art';
import { vaultedImages } from '#mobile/lib/offline/vaulted-images';
import { useWarmReads } from '#mobile/lib/offline/warm-reads.hook';
import { useUprightScene } from '#mobile/lib/orientation';
import { ProgressQueueProvider } from '#mobile/lib/progress';
import { PHONE_NETWORK } from '#mobile/lib/network-change';
import { SessionProvider, useSession } from '#mobile/lib/session';
import { useSystemLook } from '#mobile/lib/system-look.hook';
import { useUnsentPreferences } from '#mobile/lib/unsent-preferences.hook';
import { PlaybackOwnerProvider } from '#mobile/player/playback-owner';
import { useKeyboardEscape } from '../../modules/escape-key';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function onShown(): void {
  SplashScreen.hideAsync().catch(() => undefined);
  stayOpen();
}

// Stated before the first render: a swap after one repaints the whole tree. `phone` gives a field
// a real keyboard, and opens a <Select> and a <Menu> as sheets.
const MOBILE_KIT = Object.freeze({
  formFactor: 'phone' as const,
  image: vaultedImages(expoImageBackend, artVault),
  frost: BlurView,
  glass: expoGlass,
  heldMenu: systemMenu,
  sheet: MenuSheet,
  buzz,
});

if (APP_ZOOM !== 1) {
  zoomWindow(APP_ZOOM);
}

function NotificationStream() {
  useNotificationStream();
  // The socket serves the app while it is open; a tap serves the notification that opened it.
  usePushTaps();
  usePushLabels();
  // A server's grant from the relay expires, and only this app can replace one.
  usePushUpkeep();
  return null;
}

function Unsent() {
  const { client } = useSession();
  useUnsentPreferences();
  useCrashReports(client);
  return null;
}

function FreshReads() {
  const { client } = useSession();
  useBackOnScreen(client);
  useWarmReads(client);
  return null;
}

function TitlesAhead() {
  const { client } = useSession();
  useKeepAhead(client);
  return null;
}

function DirectRoute() {
  const { status, client } = useSession();
  useDirectConnection(client, status === 'signedIn', PHONE_NETWORK);
  return null;
}

function Shell() {
  const { user, client } = useSession();
  const downloadAccount = useDownloadAccount();
  const segments: string[] = useSegments();
  const upright = useUprightScene({ playerShown: segments.includes('player') });
  const theme = useAppTheme();
  const owner = useOfflineOwner(client, user);
  const { queryClient, ready } = useAccountQueries(owner);
  useKeepUser(owner, user);

  return (
    <QueryClientProvider client={queryClient}>
      <OfflineProvider client={client} queryClient={queryClient} ready={ready}>
        <I18nProvider>
          <KitLanguage>
            <ProgressQueueProvider client={client} userId={user?.id ?? null}>
              <DownloadsProvider client={client} account={downloadAccount}>
                <PhoneClipsProvider>
                  <PhoneCast>
                    <NotificationStream />
                    <DirectRoute />
                    <FreshReads />
                    <TitlesAhead />
                    <Unsent />
                    <BottomSheetModalProvider>
                      {/* Innermost: a theme swap remounts what is under it. */}
                      <RootStack theme={theme} orientation={upright} />
                      <SignedOutLinks />
                    </BottomSheetModalProvider>
                    <BrandIntro onShown={onShown} />
                  </PhoneCast>
                </PhoneClipsProvider>
              </DownloadsProvider>
            </ProgressQueueProvider>
          </KitLanguage>
        </I18nProvider>
      </OfflineProvider>
    </QueryClientProvider>
  );
}

export default function RootLayout() {
  const [kitConfig] = useState(() => {
    const deviceStore = createDeviceStore();
    keepCrashes(deviceStore);
    return configureKit({ ...MOBILE_KIT, deviceStore, ground: readMode(undefined, deviceStore) });
  });
  const typeface = useKitFonts();
  return typeface === 'loading' ? null : (
    <KitProvider config={kitConfig}>
      <WindowZoom by={APP_ZOOM}>
        <PlaybackOwnerProvider>
          <BrandFilmProvider>
            <RootShell />
          </BrandFilmProvider>
        </PlaybackOwnerProvider>
      </WindowZoom>
    </KitProvider>
  );
}

function RootShell() {
  useSystemGround();
  useSystemLook();
  useKeyboardEscape(closeNewestModal);
  return (
    <GestureHandlerRootView style={s.root}>
      <ZoomedSafeArea>
        <KitSafeInsets>
          <SessionProvider>
            <MobileAppPlatform>
              <Shell />
            </MobileAppPlatform>
          </SessionProvider>
        </KitSafeInsets>
      </ZoomedSafeArea>
    </GestureHandlerRootView>
  );
}

function MobileAppPlatform({ children }: Readonly<{ children: ReactNode }>) {
  const platform = useMobileAppPlatform();
  return <AppPlatformContext value={platform}>{children}</AppPlatformContext>;
}

const s = styles({ root: { flex: true, bg: 'bg' } });

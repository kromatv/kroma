import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { AppPlatformContext } from '@kromatv/app';
import { lanBeacon } from '@kromatv/lan-beacon';
import { CastProvider, I18nProvider as KitI18nProvider, useDirectConnection } from '@kromatv/ui';
import { expoGlass } from '@kromatv/ui/expo-glass';
import { expoImageBackend } from '@kromatv/ui/expo-image';
import {
  closeNewestModal,
  configureKit,
  KitProvider,
  onPaper,
  readMode,
  styles,
  useSystemGround,
  useTheme,
  WindowZoom,
  zoomWindow,
} from '@kromatv/ui/kit';
import { QueryClientProvider } from '@tanstack/react-query';
import { BlurView } from 'expo-blur';
import * as Device from 'expo-device';
import { useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BrandIntro } from '#mobile/components/brand-intro.component';
import { KitSafeInsets } from '#mobile/components/kit-safe-insets.component';
import { RootStack } from '#mobile/components/root-stack.component';
import { ZoomedSafeArea } from '#mobile/components/zoomed-safe-area.component';
import { APP_ZOOM } from '#mobile/lib/app-zoom';
import { useMobileAppPlatform } from '#mobile/lib/app-platform.hook';
import { createDeviceStore } from '#mobile/lib/device-store';
import { DownloadsProvider, useDownloadAccount } from '#mobile/lib/downloads';
import { useGoogleCastBridge } from '#mobile/lib/google-cast/use-google-cast-bridge.hook';
import { I18nProvider, useI18n } from '#mobile/lib/i18n';
import { useNotificationStream } from '#mobile/lib/notifications';
import { usePushTaps } from '#mobile/lib/notifications/use-push-taps.hook';
import { usePushLabels, usePushUpkeep } from '#mobile/lib/notifications/use-push.hook';
import { useAccountQueries } from '#mobile/lib/offline/account-queries.hook';
import { useKitFonts } from '#mobile/lib/kit-fonts.hook';
import { useOfflineOwner } from '#mobile/lib/offline/app-entry';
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
import { MOBILE, mobileTheme } from '#mobile/lib/theme';
import { tvReach } from '#mobile/lib/tv-reach';
import { useUnsentLanguages } from '#mobile/lib/unsent-languages.hook';
import { PlaybackOwnerProvider } from '#mobile/player/playback-owner';
import { useKeyboardEscape } from '../../modules/escape-key';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function hideSplash(): void {
  SplashScreen.hideAsync().catch(() => undefined);
}

// Stated before the first render: a swap after one repaints the whole tree. `phone` gives a field
// a real keyboard, and opens a <Select> and a <Menu> as sheets.
const MOBILE_KIT = Object.freeze({
  formFactor: 'phone' as const,
  image: vaultedImages(expoImageBackend, artVault),
  frost: BlurView,
  glass: expoGlass,
});

if (APP_ZOOM !== 1) {
  zoomWindow(APP_ZOOM);
}

function KitI18nBridge({ children }: Readonly<{ children: ReactNode }>) {
  return <KitI18nProvider locale={useI18n().locale}>{children}</KitI18nProvider>;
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

function UnsentLanguages() {
  useUnsentLanguages();
  return null;
}

function WarmReads() {
  useWarmReads(useSession().client);
  return null;
}

function DirectRoute() {
  const { status, client } = useSession();
  useDirectConnection(client, status === 'signedIn', PHONE_NETWORK);
  return null;
}

function Shell() {
  const { status, user, client } = useSession();
  const downloadAccount = useDownloadAccount();
  // Decided here: a subtree that drives the theme store from an effect remounts itself.
  const segments: string[] = useSegments();
  const inPlayer = segments.includes('player');
  const upright = useUprightScene({ playerShown: inPlayer });
  const overArtwork = status !== 'signedIn' || inPlayer;
  const ground = useTheme();
  const theme = overArtwork ? MOBILE : mobileTheme(ground, user);
  const owner = useOfflineOwner(client, user);
  const googleCast = useGoogleCastBridge();
  const { queryClient, ready } = useAccountQueries(owner);
  useKeepUser(owner, user);

  useEffect(() => {
    if (status !== 'booting') {
      hideSplash();
    }
  }, [status]);

  return (
    <QueryClientProvider client={queryClient}>
      <OfflineProvider client={client} queryClient={queryClient} ready={ready}>
        <I18nProvider>
          <KitI18nBridge>
            <ProgressQueueProvider client={client} userId={user?.id ?? null}>
              <DownloadsProvider client={client} account={downloadAccount}>
                <CastProvider
                  client={client}
                  enabled={status === 'signedIn'}
                  deviceName={Device.modelName ?? (Platform.OS === 'ios' ? 'iPhone' : 'Android')}
                  lan={lanBeacon ?? undefined}
                  googleCast={googleCast}
                  reach={tvReach}
                >
                  <NotificationStream />
                  <DirectRoute />
                  <WarmReads />
                  <UnsentLanguages />
                  <BottomSheetModalProvider>
                    {/* Innermost: a theme swap remounts what is under it. */}
                    <RootStack theme={theme} orientation={upright} />
                  </BottomSheetModalProvider>
                  <BrandIntro onBegin={hideSplash} />
                </CastProvider>
              </DownloadsProvider>
            </ProgressQueueProvider>
          </KitI18nBridge>
        </I18nProvider>
      </OfflineProvider>
    </QueryClientProvider>
  );
}

export default function RootLayout() {
  const [kitConfig] = useState(() => {
    const deviceStore = createDeviceStore();
    return configureKit({ ...MOBILE_KIT, deviceStore, ground: readMode(undefined, deviceStore) });
  });
  const typeface = useKitFonts();
  return typeface === 'loading' ? null : (
    <KitProvider config={kitConfig}>
      <WindowZoom by={APP_ZOOM}>
        <PlaybackOwnerProvider>
          <RootShell />
        </PlaybackOwnerProvider>
      </WindowZoom>
    </KitProvider>
  );
}

function RootShell() {
  useSystemGround();
  useSystemLook();
  useKeyboardEscape(closeNewestModal);
  const paper = onPaper(useTheme());
  return (
    <GestureHandlerRootView style={s.root}>
      <ZoomedSafeArea>
        <KitSafeInsets>
          <SessionProvider>
            <MobileAppPlatform>
              <StatusBar style={paper ? 'dark' : 'light'} />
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

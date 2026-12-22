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
  ThemeProvider,
  useStyles,
  useSystemGround,
  useTheme,
  WindowZoom,
  zoomWindow,
} from '@kromatv/ui/kit';
import { QueryClientProvider } from '@tanstack/react-query';
import { BlurView } from 'expo-blur';
import * as Device from 'expo-device';
import { removePendingInvocationAsync, setEntityCatalogAsync, useAppIntents } from 'expo-app-intents';
import { titleRoute } from '#mobile/lib/home-sections';
import { showTitles } from '#mobile/lib/intents/app-intents-setup';
import { answerAsks } from '#mobile/lib/intents/system-asks';
import { answerAsk } from '#mobile/lib/intents/title-ask';
import { TITLE_CATALOG } from '#mobile/lib/intents/title-catalog';
import { Stack, usePathname, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BrandIntro } from '#mobile/components/brand-intro.component';
import { KitSafeInsets } from '#mobile/components/kit-safe-insets.component';
import { ZoomedSafeArea } from '#mobile/components/zoomed-safe-area.component';
import { APP_ZOOM } from '#mobile/lib/app-zoom';
import { useMobileAppPlatform } from '#mobile/lib/app-platform.hook';
import { createDeviceStore } from '#mobile/lib/device-store';
import { DownloadsProvider, useDownloadAccount } from '#mobile/lib/downloads';
import { useGoogleCastBridge } from '#mobile/lib/google-cast/use-google-cast-bridge.hook';
import { I18nProvider, useI18n } from '#mobile/lib/i18n';
import { useNotificationStream } from '#mobile/lib/notifications';
import { usePushUpkeep, usePushLabels, usePushTaps } from '#mobile/lib/notifications/use-push.hook';
import { useAccountQueries } from '#mobile/lib/offline/account-queries.hook';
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
import { MOBILE, mobileTheme } from '#mobile/lib/theme';
import { tvReach } from '#mobile/lib/tv-reach';
import { PlaybackOwnerProvider } from '#mobile/player/playback-owner';
import { useKeyboardEscape } from '../../modules/escape-key';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

// The kit's defaults, stated once at module scope, before the first render: a
// swap after one is legal (every recipe re-resolves lazily) but would repaint
// the whole tree.
//
// `phone` is the form factor. It carries the two things that follow from it: a
// phone HAS a keyboard, so tapping a field focuses a real entry and summons the
// IME rather than the 10-foot caret form, and a phone screen has no room beside
// a trigger for a popover, so a <Select> and a <Menu> open as sheets over it.
// The image backend, the blur and the glass are inversions - a shell that
// registers none gets React Native's own <Image> and a flat wash instead.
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

// Renders nothing - it is a subscription, not a piece of the interface.
function NotificationStream() {
  useNotificationStream();
  // Taps on NATIVE pushes route from here too: the socket handles the app while
  // it is open, this handles the notification that opened it.
  usePushTaps();
  // And the buttons iOS/Android draw ON those pushes are registered from here,
  // in the app's language, whenever that language changes.
  usePushLabels();
  // The relay grant a server holds expires, and only this app can replace one -
  // so a launch is the only chance to do it before push goes quiet.
  usePushUpkeep();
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
  // The gate and the player sit over artwork and keep the dark ground. Decided here
  // because one theme store means a subtree driving it from an effect remounts itself.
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
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [status]);

  return (
    <QueryClientProvider client={queryClient}>
      <OfflineProvider client={client} queryClient={queryClient} ready={ready}>
        <I18nProvider>
          <KitI18nBridge>
            <ProgressQueueProvider client={client} userId={user?.id ?? null}>
              <DownloadsProvider client={client} account={downloadAccount}>
                {/* Which TV this phone is driving is app-wide: the button on a
                detail page, the bar above the tabs and the remote screen are
                three views of one session. */}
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
                  <BottomSheetModalProvider>
                    {/* Innermost: a theme swap REMOUNTS this subtree, so every provider
                    above it survives one and only the screens are drawn again. */}
                    <ThemeProvider theme={theme}>
                      <Stack
                        screenOptions={{
                          headerShown: false,
                          contentStyle: { backgroundColor: theme.colors.bg },
                          animation: 'fade',
                          orientation: upright,
                        }}
                      />
                    </ThemeProvider>
                  </BottomSheetModalProvider>
                  <BrandIntro ready={status !== 'booting'} />
                </CastProvider>
              </DownloadsProvider>
            </ProgressQueueProvider>
          </KitI18nBridge>
        </I18nProvider>
      </OfflineProvider>
    </QueryClientProvider>
  );
}

function ProbeIntents() {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    console.warn('PROBE path', path);
  }, [path]);
  useEffect(() => {
    void setEntityCatalogAsync(TITLE_CATALOG, [
      { id: 'movie:spot', title: 'Youkaliprobe', subtitle: 'Film 2020', synonyms: [] },
    ])
      .then(() => showTitles())
      .then(() => console.warn('PROBE indexed'))
      .catch((error: unknown) => console.warn('PROBE index failed', String(error)));
  }, []);
  useAppIntents((pending, fresh) => {
    console.warn('PROBE intents', JSON.stringify({ pending, fresh }));
    return answerAsks(pending, {
      forget: removePendingInvocationAsync,
      title: (ask) =>
        answerAsk(ask, {
          playback: { upNext: () => Promise.resolve(null), itemProgress: () => Promise.resolve(null) },
          open: (target) => {
            console.warn('PROBE open', titleRoute(target));
            router.push(titleRoute(target));
          },
          play: () => Promise.resolve(),
        }),
      clearWatched: () => undefined,
    });
  });
  return null;
}

export default function RootLayout() {
  const [kitConfig] = useState(() => {
    const deviceStore = createDeviceStore();
    return configureKit({ ...MOBILE_KIT, deviceStore, ground: readMode(undefined, deviceStore) });
  });
  return (
    <KitProvider config={kitConfig}>
      <WindowZoom by={APP_ZOOM}>
        <PlaybackOwnerProvider>
          <ProbeIntents />
          <RootShell />
        </PlaybackOwnerProvider>
      </WindowZoom>
    </KitProvider>
  );
}

function RootShell() {
  const s = useStyles(sDefinition);
  useSystemGround();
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

const sDefinition = styles({ root: { flex: true, bg: 'bg' } });

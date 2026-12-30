import { color, useTheme } from '@kromatv/ui/kit';
import { type ErrorBoundaryProps, Redirect, Stack } from 'expo-router';
import { getFocusedRouteNameFromRoute } from 'expo-router/react-navigation';
import type { ComponentProps } from 'react';
import { SteeredRoom } from '#mobile/components/cast/remote-room.component';
import { underBar } from '#mobile/components/under-bar-layout';
import { CompatGate } from '#mobile/components/compat-gate.component';
import { RemoteActivity } from '#mobile/components/cast/remote-activity.component';
import { DownloadsActivity } from '#mobile/components/downloads/downloads-activity.component';
import { Failure } from '#mobile/components/failure-boundary.component';
import { OfflineNotice } from '#mobile/components/offline-notice.component';
import { TroublePage } from '#mobile/components/trouble.component';
import { APP_ZOOM } from '#mobile/lib/app-zoom';
import { useT } from '#mobile/lib/i18n';
import { IconShortcuts } from '#mobile/lib/icon-shortcuts/icon-shortcuts.component';
import { SystemIntents } from '#mobile/lib/intents/system-intents.component';
import { FollowFilms } from '#mobile/lib/links/follow-films.component';
import { FollowLinks } from '#mobile/lib/links/follow-links.component';
import { AppModuleHost } from '#mobile/lib/modules/app-module-host.component';
import { appEntry } from '#mobile/lib/offline/app-entry';
import { useKeptReadsReady } from '#mobile/lib/offline/offline';
import { lockUpright, useUprightOrientation } from '#mobile/lib/orientation';
import { useSession } from '#mobile/lib/session';
import { tabTitle } from '#mobile/lib/tab-destinations';
import { MOBILE } from '#mobile/lib/theme';
import { useTopBar } from '#mobile/lib/top-bar.hook';
import { useKidsRoutes } from '#mobile/lib/use-kids-routes.hook';
import { WidgetsPublisher } from '#mobile/lib/widgets';

const PLAYER_SCREEN = {
  dangerouslySingular: true,
  listeners: {
    transitionEnd: ({ data }) => {
      if (data.closing) {
        lockUpright();
      }
    },
  },
  options: {
    headerShown: false,
    autoHideHomeIndicator: true,
    animation: 'fade',
    gestureEnabled: false,
    presentation: APP_ZOOM === 1 ? 'fullScreenModal' : 'card',
    contentStyle: { backgroundColor: color('bg', MOBILE) },
  },
} satisfies Omit<ComponentProps<typeof Stack.Screen>, 'name'>;

const NO_BAR = { headerShown: false };

function AppStack() {
  const t = useT();
  const theme = useTheme();
  const topBar = useTopBar();
  const upright = useUprightOrientation();

  return (
    <Stack
      screenLayout={underBar}
      screenOptions={(bar) => ({
        ...topBar(bar),
        contentStyle: { backgroundColor: color('bg', theme) },
        orientation: upright,
      })}
    >
      <Stack.Screen
        name="(tabs)"
        options={({ route }) => ({
          ...NO_BAR,
          title: t(tabTitle(getFocusedRouteNameFromRoute(route))),
        })}
      />
      <Stack.Screen name="welcome" options={NO_BAR} />
      <Stack.Screen name="admin" options={NO_BAR} />
      <Stack.Screen name="cast" options={NO_BAR} />
      <Stack.Screen name="player/[id]" {...PLAYER_SCREEN} />
      <Stack.Screen name="trailer/[kind]/[tmdbId]" {...PLAYER_SCREEN} />
    </Stack>
  );
}

/** In place of everything behind the auth gate, should a part of it that is no page throw. */
export function ErrorBoundary({ error, retry }: Readonly<ErrorBoundaryProps>) {
  return <Failure error={error} retry={() => void retry()} as={TroublePage} />;
}

/** Everything behind the auth gate: tabs, detail pages, the players. */
export default function AppLayout() {
  const { serverUrl, status } = useSession();
  const entry = appEntry({ status, keptReadsReady: useKeptReadsReady() });
  useKidsRoutes();
  if (entry === 'wait') {
    return null;
  }
  if (entry === 'signedOut') {
    return <Redirect href={serverUrl ? '/sign-in' : '/sign-in?phase=server'} />;
  }
  return (
    <CompatGate>
      <AppModuleHost>
        <SystemIntents />
        <WidgetsPublisher />
        <DownloadsActivity />
        <RemoteActivity />
        <IconShortcuts />
        <OfflineNotice />
        <SteeredRoom>
          <AppStack />
        </SteeredRoom>
        <FollowLinks signedInTo={serverUrl} />
        <FollowFilms />
      </AppModuleHost>
    </CompatGate>
  );
}

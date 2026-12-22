import { color, useTheme } from '@kromatv/ui/kit';
import { Redirect, Stack } from 'expo-router';
import type { ComponentProps } from 'react';
import { SteeredRoom } from '#mobile/components/cast/remote-room.component';
import { CompatGate } from '#mobile/components/compat-gate.component';
import { APP_ZOOM } from '#mobile/lib/app-zoom';
import { SystemIntents } from '#mobile/lib/intents/system-intents.component';
import { AppModuleHost } from '#mobile/lib/modules/app-module-host.component';
import { appEntry } from '#mobile/lib/offline/app-entry';
import { useKeptReadsReady } from '#mobile/lib/offline/offline';
import { lockUpright, useUprightOrientation } from '#mobile/lib/orientation';
import { useSession } from '#mobile/lib/session';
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
    autoHideHomeIndicator: true,
    animation: 'fade',
    gestureEnabled: false,
    presentation: APP_ZOOM === 1 ? 'fullScreenModal' : 'card',
  },
} satisfies Omit<ComponentProps<typeof Stack.Screen>, 'name'>;

function AppStack() {
  const theme = useTheme();
  const upright = useUprightOrientation();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: color('bg', theme) },
        orientation: upright,
      }}
    >
      <Stack.Screen name="player/[id]" {...PLAYER_SCREEN} />
      <Stack.Screen name="trailer/[kind]/[tmdbId]" {...PLAYER_SCREEN} />
    </Stack>
  );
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
    return <Redirect href={serverUrl ? '/sign-in' : '/connect'} />;
  }
  return (
    <CompatGate>
      <AppModuleHost>
        <SystemIntents />
        <WidgetsPublisher />
        <SteeredRoom>
          <AppStack />
        </SteeredRoom>
      </AppModuleHost>
    </CompatGate>
  );
}

import { activeTheme, color, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { Redirect, Stack } from 'expo-router';
import type { ComponentProps } from 'react';
import { CompatGate } from '#mobile/components/compat-gate.component';
import { AppModuleHost } from '#mobile/lib/modules/app-module-host.component';
import { useKeptReadsReady } from '#mobile/lib/offline/offline';
import { lockUpright, useUprightOrientation } from '#mobile/lib/orientation';
import { useSession } from '#mobile/lib/session';
import { useKidsRoutes } from '#mobile/lib/use-kids-routes.hook';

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
    presentation: 'fullScreenModal',
  },
} satisfies Omit<ComponentProps<typeof Stack.Screen>, 'name'>;

type Entry = 'wait' | 'signedOut' | 'in';

function useEntry(): Entry {
  const { status } = useSession();
  const keptReadsReady = useKeptReadsReady();
  if (status === 'signedIn') {
    return keptReadsReady ? 'in' : 'wait';
  }
  return status === 'booting' ? 'wait' : 'signedOut';
}

/** Everything behind the auth gate: tabs, detail pages, the players. */
export default function AppLayout() {
  const scope = useStyleScope();
  useThemeVersion();
  const upright = useUprightOrientation();

  const { serverUrl } = useSession();
  const entry = useEntry();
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
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: color('bg', activeTheme(scope.theme)) },
            orientation: upright,
          }}
        >
          <Stack.Screen name="player/[id]" {...PLAYER_SCREEN} />
          <Stack.Screen name="trailer/[kind]/[tmdbId]" {...PLAYER_SCREEN} />
        </Stack>
      </AppModuleHost>
    </CompatGate>
  );
}

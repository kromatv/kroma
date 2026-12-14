import { activeTheme, color, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { Redirect, Stack } from 'expo-router';
import type { ComponentProps } from 'react';
import { CompatGate } from '#mobile/components/compat-gate.component';
import { lockUpright, PLAYER_ORIENTATION, useUprightOrientation } from '#mobile/lib/orientation';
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
    orientation: PLAYER_ORIENTATION,
  },
} satisfies Omit<ComponentProps<typeof Stack.Screen>, 'name'>;

/** Everything behind the auth gate: tabs, detail pages, the players. */
export default function AppLayout() {
  const scope = useStyleScope();
  useThemeVersion();
  const upright = useUprightOrientation();

  const { status, serverUrl } = useSession();
  useKidsRoutes();
  if (status === 'booting') {
    return null;
  }
  if (status !== 'signedIn') {
    return <Redirect href={serverUrl ? '/sign-in' : '/connect'} />;
  }
  return (
    <CompatGate>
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
    </CompatGate>
  );
}

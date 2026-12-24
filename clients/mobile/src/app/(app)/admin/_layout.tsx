import { ConsoleModalHosts, ConsoleProvider } from '@kromatv/admin';
import { isAnyAdmin } from '@kromatv/module-sdk';
import {
  activeTheme,
  ConfirmHost,
  color,
  Toaster,
  useBreakpoint,
  useStyleScope,
} from '@kromatv/ui/kit';
import { Redirect, Stack } from 'expo-router';
import { useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConsoleFrame } from '#mobile/components/console-frame.component';
import { underBar } from '#mobile/components/under-bar-layout';
import { useMobileAdminPlatform } from '#mobile/lib/admin-platform.hook';
import { backHidden, ConsoleLayoutContext, useConsoleLayout } from '#mobile/lib/console-layout';
import { useClient, useSession } from '#mobile/lib/session';
import { useTopBar } from '#mobile/lib/top-bar.hook';

export const unstable_settings = { initialRouteName: 'index' };

function ConsoleStack() {
  const scope = useStyleScope();
  const layout = useConsoleLayout();
  const topBar = useTopBar();
  return (
    <Stack
      screenLayout={underBar}
      screenOptions={(bar) => ({
        ...topBar(bar),
        ...backHidden(layout, bar.route.name),
        animation: layout === 'split' ? 'none' : 'default',
        contentStyle: { backgroundColor: color('bg', activeTheme(scope.theme)) },
      })}
    />
  );
}

function Console() {
  const insets = useSafeAreaInsets();
  const { user } = useSession();
  const client = useClient();
  const platform = useMobileAdminPlatform(client.baseUrl);
  const host = useMemo(() => ({ client, user, apiBase: client.baseUrl }), [client, user]);
  const layout = useBreakpoint() === 'base' ? 'stack' : 'split';
  return (
    <ConsoleProvider host={host} platform={platform}>
      <ConsoleLayoutContext value={layout}>
        <ConfirmHost>
          <ConsoleFrame serverUrl={client.baseUrl}>
            <ConsoleStack />
          </ConsoleFrame>
          <ConsoleModalHosts />
        </ConfirmHost>
      </ConsoleLayoutContext>
      <Toaster
        position="bottom-center"
        inset={{ x: 16, top: insets.top + 16, bottom: insets.bottom + 16 }}
      />
    </ConsoleProvider>
  );
}

/** The server console: its screens share one watch on the server's events, the
 *  console's dialogs, its questions and its notices. Where the window is
 *  regular its menu stands beside the page shown, which follows the width of
 *  its own pane, and the pages it lists have no way back. An account with no admin right is sent back. */
export default function AdminLayout() {
  const { user } = useSession();
  if (!isAnyAdmin(user)) {
    return <Redirect href="/profile" />;
  }
  return <Console />;
}

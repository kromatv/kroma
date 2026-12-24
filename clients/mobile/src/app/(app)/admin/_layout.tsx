import { ConsoleModalHosts, ConsoleProvider } from '@kromatv/admin';
import { isAnyAdmin } from '@kromatv/module-sdk';
import {
  activeTheme,
  BreakpointScope,
  Box,
  ConfirmHost,
  color,
  Divider,
  styles,
  Toaster,
  useBreakpoint,
  useStyleScope,
} from '@kromatv/ui/kit';
import { Redirect, Stack } from 'expo-router';
import { useMemo } from 'react';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConsoleSidebar } from '#mobile/components/console-sidebar.component';
import { underBar } from '#mobile/components/under-bar-layout';
import { useMobileAdminPlatform } from '#mobile/lib/admin-platform.hook';
import {
  backHidden,
  CONSOLE_SIDEBAR,
  ConsoleLayoutContext,
  useConsoleLayout,
} from '#mobile/lib/console-layout';
import { NavBesideContext } from '#mobile/lib/layout';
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

function useDetailInsets() {
  const insets = useSafeAreaInsets();
  const split = useConsoleLayout() === 'split';
  return useMemo(() => (split ? { ...insets, left: 0 } : insets), [split, insets]);
}

function ConsoleFrame({ serverUrl }: Readonly<{ serverUrl: string }>) {
  const split = useConsoleLayout() === 'split';
  const insets = useDetailInsets();
  return (
    <Box style={s.frame}>
      {split ? (
        <>
          <ConsoleSidebar serverUrl={serverUrl} />
          <Divider vertical />
        </>
      ) : null}
      <NavBesideContext value={split ? CONSOLE_SIDEBAR : 0}>
        <SafeAreaInsetsContext value={insets}>
          <BreakpointScope style={s.detail}>
            <ConsoleStack />
          </BreakpointScope>
        </SafeAreaInsetsContext>
      </NavBesideContext>
    </Box>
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
          <ConsoleFrame serverUrl={client.baseUrl} />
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

const s = styles({
  frame: { flex: 1, row: true },
  detail: { flex: 1, minW: 0 },
});

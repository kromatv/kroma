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
  useStyles,
} from '@kromatv/ui/kit';
import { type NativeStackNavigationOptions, Redirect, Stack } from 'expo-router';
import { useMemo } from 'react';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConsoleSidebar } from '#mobile/components/console-sidebar.component';
import { useMobileAdminPlatform } from '#mobile/lib/admin-platform.hook';
import { ConsoleLayoutContext, hasWayBack, useConsoleLayout } from '#mobile/lib/console-layout';
import { useClient, useSession } from '#mobile/lib/session';
import { useTopBar } from '#mobile/lib/top-bar.hook';

export const unstable_settings = { initialRouteName: 'index' };

const NO_WAY_BACK: NativeStackNavigationOptions = {
  headerBackVisible: false,
  headerLeft: undefined,
  unstable_headerLeftItems: undefined,
};

function ConsoleStack() {
  const scope = useStyleScope();
  const layout = useConsoleLayout();
  const topBar = useTopBar();
  return (
    <Stack
      screenOptions={(bar) => ({
        ...topBar(bar),
        ...(hasWayBack(layout, bar.route.name) ? null : NO_WAY_BACK),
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
  const s = useStyles(sDefinition);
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
      <SafeAreaInsetsContext value={insets}>
        <BreakpointScope style={s.detail}>
          <ConsoleStack />
        </BreakpointScope>
      </SafeAreaInsetsContext>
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

const sDefinition = styles({
  frame: { flex: 1, row: true },
  detail: { flex: 1, minW: 0 },
});

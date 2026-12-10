import { ConsoleModalHosts, ConsoleProvider } from '@kromatv/admin';
import { isAnyAdmin } from '@kromatv/module-sdk';
import { activeTheme, color, Toaster, useStyleScope } from '@kromatv/ui/kit';
import { Redirect, Stack } from 'expo-router';
import { useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMobileAdminPlatform } from '#mobile/lib/admin-platform.hook';
import { useClient, useSession } from '#mobile/lib/session';

/** The server console: its screens share one watch on the server's events, the
 *  console's dialogs and its notices. An account with no admin right is sent
 *  back. */
export default function AdminLayout() {
  const scope = useStyleScope();
  const insets = useSafeAreaInsets();
  const { user } = useSession();
  const client = useClient();
  const platform = useMobileAdminPlatform(client.baseUrl);
  const host = useMemo(() => ({ client, user, apiBase: client.baseUrl }), [client, user]);
  if (!isAnyAdmin(user)) {
    return <Redirect href="/profile" />;
  }
  return (
    <ConsoleProvider host={host} platform={platform}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: color('bg', activeTheme(scope.theme)) },
        }}
      />
      <ConsoleModalHosts />
      <Toaster
        position="bottom-center"
        inset={{ x: 16, top: insets.top + 16, bottom: insets.bottom + 16 }}
      />
    </ConsoleProvider>
  );
}

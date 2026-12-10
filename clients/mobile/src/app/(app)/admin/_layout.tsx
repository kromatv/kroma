import { ConsoleModalHosts, ConsoleProvider } from '@kromatv/admin';
import { isAnyAdmin } from '@kromatv/module-sdk';
import { activeTheme, color, useStyleScope } from '@kromatv/ui/kit';
import { Redirect, Stack } from 'expo-router';
import { useMemo } from 'react';
import { useMobileAdminPlatform } from '#mobile/lib/admin-platform.hook';
import { useClient, useSession } from '#mobile/lib/session';

/** The server console: its screens share one watch on the server's events and
 *  the console's dialogs. An account with no admin right is sent back. */
export default function AdminLayout() {
  const scope = useStyleScope();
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
    </ConsoleProvider>
  );
}

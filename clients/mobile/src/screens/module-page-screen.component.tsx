import {
  AdminHostProvider,
  type AdminHostValue,
  ModuleRouteOutlet,
  ModuleUnavailable,
} from '@kromatv/module-sdk';
import { ConfirmHost, styles, Toaster, useStyles } from '@kromatv/ui/kit';
import { useLocalSearchParams } from 'expo-router';
import { Fragment, type ReactNode, useMemo } from 'react';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageHeader } from '#mobile/components/page-header.component';
import { Screen } from '#mobile/components/ui';
import { modulePageTitle, useAppModulePages } from '#mobile/lib/modules/app-module-pages';
import { modulePagePath } from '#mobile/lib/modules/module-page-path';
import { useClient, useSession } from '#mobile/lib/session';
import { spacing } from '#mobile/lib/theme';

function AccountModuleHost({ children }: Readonly<{ children: ReactNode }>) {
  const client = useClient();
  const { user } = useSession();
  const host = useMemo<AdminHostValue>(
    () => ({ client, user, apiBase: client.baseUrl, moduleMount: 'account' }),
    [client, user],
  );
  return <AdminHostProvider value={host}>{children}</AdminHostProvider>;
}

/** The page a module registered outside the console at the path the address
 *  names, under a header with its name and the way back, reaching the
 *  module's routes at the mount any account may use. */
export default function ModulePage() {
  const s = useStyles(sDefinition);
  const insets = useSafeAreaInsets();
  const path = modulePagePath(useLocalSearchParams<{ path?: string | string[] }>().path);
  const title = modulePageTitle(useAppModulePages(), path);
  return (
    <AccountModuleHost>
      <ConfirmHost>
        <Screen padded={false}>
          <PageHeader title={title} />
          <ScrollView
            contentContainerStyle={[s.body, { paddingBottom: insets.bottom + spacing.xl }]}
          >
            <ModuleRouteOutlet path={path} notFound={<ModuleUnavailable />} frame={Fragment} />
          </ScrollView>
        </Screen>
        <Toaster
          position="bottom-center"
          inset={{ x: 16, top: insets.top + 16, bottom: insets.bottom + 16 }}
        />
      </ConfirmHost>
    </AccountModuleHost>
  );
}

const PAGE_WIDTH = 960;

const sDefinition = styles({
  body: { w: '100%', maxW: PAGE_WIDTH, self: 'center', px: spacing.md, pt: spacing.xs },
});

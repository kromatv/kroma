import {
  AdminHostProvider,
  type AdminHostValue,
  ModuleRouteOutlet,
  ModuleUnavailable,
} from '@kromatv/module-sdk';
import { ConfirmHost, styles, Toaster, useBreakpoint, useStyles } from '@kromatv/ui/kit';
import { useLocalSearchParams } from 'expo-router';
import { Fragment, type ReactNode, useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TitledPage } from '#mobile/components/titled-page.component';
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
 *  names, under a bar that holds the page's title on a phone, reaching the
 *  module's routes at the mount any account may use. */
export default function ModulePage() {
  const s = useStyles(sDefinition);
  const insets = useSafeAreaInsets();
  const title = useBreakpoint() === 'base' ? 'bar' : 'page';
  const path = modulePagePath(useLocalSearchParams<{ path?: string | string[] }>().path);
  return (
    <AccountModuleHost>
      <ConfirmHost>
        <TitledPage title={title} contentContainerStyle={s.body}>
          <ModuleRouteOutlet path={path} notFound={<ModuleUnavailable />} frame={Fragment} />
        </TitledPage>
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
  body: {
    w: '100%',
    maxW: PAGE_WIDTH,
    self: 'center',
    px: spacing.md,
    pt: spacing.xs,
    pb: spacing.xl,
  },
});

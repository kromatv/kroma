import { ConsoleProvider } from '@kromatv/admin';
import { AddEngineHost, ModuleSlotProvider } from '@kromatv/module-sdk';
import { type ReactNode, useMemo } from 'react';
import { ScrollView } from 'react-native';
import { AdminModalHosts } from '#web/features/admin/modal-hosts.component';
import { openShop } from '#web/features/admin/open-shop';
import { AdminMobileTopbar, AdminSidebar } from '#web/features/admin/shell-sidebar.component';
import { useWebAdminPlatform } from '#web/features/admin/use-web-admin-platform.hook';
import { ADMIN_SCROLLER, ADMIN_SCROLLER_CONTENT } from '#web/features/admin/web-style';
import { useModuleRegistry } from '#web/modules/module-host-provider.component';
import { apiBase } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';
import { PageFrame } from '#web/shared/ui';
import { MediaInfoModal } from '#web/shared/ui/media/media-info-modal.component';

export { useAdmin } from '@kromatv/admin';
export { PageHeader } from '@kromatv/ui/kit';
export { Denied, isAnyAdmin, useAsyncAction, useCap, usePoll } from '#web/features/admin/hooks';

export function AdminProvider({ children }: Readonly<{ children: ReactNode }>) {
  const moduleRegistry = useModuleRegistry();
  const platform = useWebAdminPlatform();
  const { client, user } = useAuth();
  const host = useMemo(
    () => ({
      client,
      user,
      apiBase: apiBase(),
      openMediaInfo: (id: string, title: string) => {
        void MediaInfoModal.call({ id, title });
      },
      openShop,
    }),
    [client, user],
  );

  return (
    <ConsoleProvider host={host} platform={platform}>
      <ModuleSlotProvider registry={moduleRegistry}>
        <AddEngineHost>{children}</AddEngineHost>
      </ModuleSlotProvider>
    </ConsoleProvider>
  );
}

export function AdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <AdminProvider>
      <AdminModalHosts />
      <AdminSidebar>
        <AdminMobileTopbar />
        <ScrollView style={ADMIN_SCROLLER} contentContainerStyle={ADMIN_SCROLLER_CONTENT}>
          <PageFrame>{children}</PageFrame>
        </ScrollView>
      </AdminSidebar>
    </AdminProvider>
  );
}

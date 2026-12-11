import { AdminHostProvider, type AdminHostValue, useAdminHost, usePoll } from '@kromatv/module-sdk';
import { type ReactNode, useMemo } from 'react';
import { type AdminPlatform, AdminPlatformContext } from '#admin/admin-platform';
import { ExportModal } from '#admin/backup-export.component';
import { ImportModal } from '#admin/backup-import.component';
import { StopStreamModal } from '#admin/dashboard-now-playing.component';
import { ScheduleModal } from '#admin/jobs-schedule.component';
import { AddLibraryModal, ManageLibraryModal } from '#admin/libraries-modals.component';
import { PermissionsSheet } from '#admin/module-permissions-sheet.component';
import { ReportDrawer } from '#admin/report-drawer.component';
import { PipelineDrawer } from '#admin/pipeline-drawer.component';
import { ApproveJoinModal } from '#admin/users-approve-modal.component';
import { EditUserModal } from '#admin/users-edit-modal.component';
import { InviteModal } from '#admin/users-invite-modal.component';
import { KidsModal } from '#admin/users-kids-modal.component';
import { AdminContext } from '#admin/shell-context';
import { useAdminLiveRefresh } from '#admin/use-admin-live-refresh.hook';

const SERVER_POLL_MS = 15000;

export interface ConsoleProviderProps {
  host: AdminHostValue;
  platform: AdminPlatform;
  children: ReactNode;
}

/** Everything a console page reads: the signed-in client, the shell's
 *  services, and the server it reports on, kept fresh by the server's events. */
export function ConsoleProvider({ host, platform, children }: Readonly<ConsoleProviderProps>) {
  return (
    <AdminHostProvider value={host}>
      <AdminPlatformContext value={platform}>
        <ServerInfo>{children}</ServerInfo>
      </AdminPlatformContext>
    </AdminHostProvider>
  );
}

function ServerInfo({ children }: Readonly<{ children: ReactNode }>) {
  const { client } = useAdminHost();
  const { data: serverInfo } = usePoll(
    ['admin', 'server'],
    () => client.admin.server(),
    SERVER_POLL_MS,
  );
  useAdminLiveRefresh();
  const value = useMemo(() => ({ serverInfo }), [serverInfo]);
  return <AdminContext value={value}>{children}</AdminContext>;
}

/** The hosts of the console's own dialogs, rendered once beside its pages. */
export function ConsoleModalHosts() {
  return (
    <>
      <StopStreamModal />
      <ReportDrawer />
      <PipelineDrawer />
      <EditUserModal />
      <ApproveJoinModal />
      <InviteModal />
      <KidsModal />
      <ScheduleModal />
      <AddLibraryModal />
      <ManageLibraryModal />
      <ExportModal />
      <ImportModal />
      <PermissionsSheet />
    </>
  );
}

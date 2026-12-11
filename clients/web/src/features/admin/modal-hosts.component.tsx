// Mount points for the admin console's imperative modals: each callable needs
// exactly one host rendered while it can be called.
import { ConsoleModalHosts } from '@kromatv/admin';
import { InstallModal } from '#web/features/admin/module-install.component';
import { PermissionsSheet } from '#web/features/admin/module-permissions-sheet.component';
import { UploadConsentModal } from '#web/features/admin/module-upload-consent.component';
import { RegistriesDrawer } from '#web/features/admin/module-registries.component';
import { MediaInfoModal } from '#web/shared/ui/media-info-modal.component';

export function AdminModalHosts() {
  return (
    <>
      <ConsoleModalHosts />
      <InstallModal />
      <UploadConsentModal />
      <PermissionsSheet />
      <RegistriesDrawer />
      {/* Lent to modules through `openMediaInfo` on the admin host. */}
      <MediaInfoModal />
    </>
  );
}

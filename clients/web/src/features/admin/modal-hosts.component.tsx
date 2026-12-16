// Mount points for the admin console's imperative modals: each callable needs
// exactly one host rendered while it can be called.
import { ConsoleModalHosts } from '@kromatv/admin';
import { MediaInfoModal } from '#web/shared/ui/media/media-info-modal.component';

export function AdminModalHosts() {
  return (
    <>
      <ConsoleModalHosts />
      {/* Lent to modules through `openMediaInfo` on the admin host. */}
      <MediaInfoModal />
    </>
  );
}

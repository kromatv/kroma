import { ConsoleModalHosts } from '@kromatv/admin';
import { MediaInfoModal } from '#web/shared/ui/media/media-info-modal.component';

export function AdminModalHosts() {
  return (
    <>
      <ConsoleModalHosts />
      <MediaInfoModal />
    </>
  );
}

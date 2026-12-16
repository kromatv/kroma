// Mount points for the catalog feature's imperative modals (react-call). Each
// callable needs exactly one Root rendered while it can be called; hosting them
// here (mounted by the authenticated `_app` layout) lets every call site drop
// its `useState(open)` + conditional render in favour of `await Modal.call(props)`.

import { ArtworkDialog } from '#web/features/catalog/artwork/artwork-dialog.component';
import { RematchDialog } from '#web/features/catalog/rematch/rematch-dialog.component';
import { ReportDialog } from '#web/features/catalog/detail/report-dialog.component';
import { TitleInfoDialog } from '#web/features/catalog/title-info/title-info-dialog.component';
import { MediaInfoModal } from '#web/shared/ui/media/media-info-modal.component';

export function CatalogModalHosts() {
  return (
    <>
      <ArtworkDialog />
      <MediaInfoModal />
      <RematchDialog />
      <ReportDialog />
      <TitleInfoDialog />
    </>
  );
}

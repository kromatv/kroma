import { dialogOnDemand } from '#web/shared/ui/dialog/dialog-on-demand';
import type { MediaInfoProps } from '#web/shared/ui/media/media-info-panel.component';

/** The dialog that lists the files behind a title and what is in them:
 *  `await MediaInfoModal.call({ id, title })` resolves once it is closed. */
export const MediaInfoModal = dialogOnDemand<MediaInfoProps>(() =>
  import('./media-info-panel.component').then((panel) => panel.MediaInfoPanel),
);

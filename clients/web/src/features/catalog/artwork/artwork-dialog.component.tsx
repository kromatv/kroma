import type { ArtworkProps } from '#web/features/catalog/artwork/artwork-panel.component';
import { dialogOnDemand } from '#web/shared/ui/dialog/dialog-on-demand';

/** The pictures an admin uploads for a title: the poster, the backdrop and the
 * logo of a film or a show unless `roles` names others, such as an episode's
 * `still` or a season's `poster`. Each slot shows the picture in place while
 * none is uploaded (`shown`), and a picked poster, backdrop or still is framed
 * to its slot's shape before it is sent. Open with `await ArtworkDialog.call({
 * kind, id, title, roles, shown })`; it resolves on dismiss. */
export const ArtworkDialog = dialogOnDemand<ArtworkProps>(() =>
  import('./artwork-panel.component').then((panel) => panel.ArtworkPanel),
);

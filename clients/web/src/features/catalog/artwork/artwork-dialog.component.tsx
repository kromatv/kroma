import type { ArtworkProps } from '#web/features/catalog/artwork/artwork-panel.component';
import { dialogOnDemand } from '#web/shared/ui/dialog/dialog-on-demand';

/** The pictures of a title: the poster, the backdrop and the logo of a film or a
 * show, a show's banner, and the poster and the banner of a season, unless
 * `roles` names others, such as an episode's `still`. Each is shown as the title
 * shows it, and an admin puts another one there: one of those TMDB has, a file
 * framed to the picture's shape, or a link. Open with
 * `await ArtworkDialog.call({ kind, id, title, roles })`; it resolves on
 * dismiss. */
export const ArtworkDialog = dialogOnDemand<ArtworkProps>(() =>
  import('./artwork-panel.component').then((panel) => panel.ArtworkPanel),
);

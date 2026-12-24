import type {
  RematchOutcome,
  RematchProps,
} from '#web/features/catalog/rematch/rematch-panel.component';
import { dialogOnDemand } from '#web/shared/ui/dialog/dialog-on-demand';

/** The TMDB titles one film or show could be, each with how sure the matcher is,
 * for someone who manages the library to pick from. Open with
 * `await RematchDialog.call({ kind, id, title })`. It resolves `'applied'` once a
 * correction is queued, `'dismissed'` on dismiss, and `'edit'` when TMDB found
 * nothing and the person chose to write the title's info by hand. */
export const RematchDialog = dialogOnDemand<RematchProps, RematchOutcome>(() =>
  import('./rematch-panel.component').then((panel) => panel.RematchPanel),
);

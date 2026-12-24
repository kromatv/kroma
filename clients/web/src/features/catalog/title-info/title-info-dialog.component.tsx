import type { TitleInfoProps } from '#web/features/catalog/title-info/title-info-panel.component';
import { dialogOnDemand } from '#web/shared/ui/dialog/dialog-on-demand';

/** The name, original title, sort title, release date, age rating, runtime,
 * original language, countries, tagline, summary, genres, studios, directors
 * and cast a person who manages the library writes by hand for a film or a
 * show, the name, air date and summary for an episode (`kind: 'episode'`), and
 * the name and summary for a season (`kind: 'season'`).
 * Each field shows what the page shows until it changes, and a reset hands it
 * back to the `.nfo` file or the provider. Open with
 * `await TitleInfoDialog.call({ kind, id, title, shown })`; it resolves on
 * dismiss and once the edit is saved. */
export const TitleInfoDialog = dialogOnDemand<TitleInfoProps>(() =>
  import('./title-info-panel.component').then((panel) => panel.TitleInfoPanel),
);

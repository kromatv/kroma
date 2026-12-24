import type { Translate } from '@kromatv/i18n';
import type { PosterAction } from '#web/shared/ui/posters/poster-action-bar.component';

/** What a tile knows of the viewer's list and history, and how it changes them.
 *  A mark with nothing to change it, or nothing known, has no disc. */
export interface TileToggles {
  inList?: boolean | null;
  onToggleList?: () => void;
  watched?: boolean | null;
  onToggleWatched?: () => void;
}

export function tileActions(
  t: Translate,
  { inList, onToggleList, watched, onToggleWatched }: Readonly<TileToggles>,
): PosterAction[] {
  const actions: PosterAction[] = [];
  if (inList != null && onToggleList) {
    actions.push({
      key: 'list',
      icon: inList ? 'bookmark-filled' : 'bookmark',
      label: t(inList ? 'content.removeFromList' : 'content.addToList'),
      active: inList,
      onSelect: onToggleList,
    });
  }
  if (watched != null && onToggleWatched) {
    actions.push({
      key: 'watched',
      icon: 'eye',
      label: t(watched ? 'content.markUnwatched' : 'content.markWatched'),
      active: watched,
      onSelect: onToggleWatched,
    });
  }
  return actions;
}

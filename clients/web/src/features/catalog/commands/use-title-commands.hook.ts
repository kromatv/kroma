import type { ItemId } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { useTitleActions } from '#web/features/catalog/commands/use-title-actions.hook';
import { useCommands } from '#web/shared/lib/commands/command-menu';
import { savedTitleId } from '#web/shared/lib/catalog/saved-title-id';
import type { TitleView } from '#web/shared/lib/catalog/title-view';

/** What a title's page offers the command menu while it is on screen. */
export function useTitleCommands(view: TitleView, play: (id: ItemId) => void): void {
  const t = useT();
  const { list, watched, notInterested } = useTitleActions();
  const playable = view.localId == null ? null : view.playable;
  const id = savedTitleId(view.kind, view.localId, view.tmdbId);
  const local = savedTitleId(view.kind, view.localId, null);

  useCommands(
    [
      playable && { label: t('content.play'), icon: 'player-play', run: () => play(playable.id) },
      id && list(id),
      id && watched(id),
      local && notInterested(local),
    ],
    { meta: view.title },
  );
}

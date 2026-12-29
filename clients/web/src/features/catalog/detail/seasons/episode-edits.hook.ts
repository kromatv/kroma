import { hasPermission } from '@kromatv/client/accounts';
import type { MediaItem } from '@kromatv/client/media';
import { ArtworkDialog } from '#web/features/catalog/artwork/artwork-dialog.component';
import { placedName } from '#web/features/catalog/detail/seasons/episode-name';
import { useReloadShow } from '#web/features/catalog/detail/use-reload-show.hook';
import { TitleInfoDialog } from '#web/features/catalog/title-info/title-info-dialog.component';
import { useAuth } from '#web/shared/lib/providers/auth';

const STILL = ['still'] as const;

/** What a person who manages the library can change of an episode: its name, air date and summary,
 * and its thumbnail. Its show is read again once they are done. Null for anyone else. */
export function useEpisodeEdits(episode: MediaItem) {
  const { user } = useAuth();
  const reloadAfter = useReloadShow(episode.showId);
  if (!user || !hasPermission(user, 'library.manage')) {
    return null;
  }
  const id = episode.id;
  const title = placedName(episode);
  return {
    info: () => void reloadAfter(TitleInfoDialog.call({ kind: 'episode', id, title })),
    still: () => void reloadAfter(ArtworkDialog.call({ kind: 'item', id, title, roles: STILL })),
  };
}

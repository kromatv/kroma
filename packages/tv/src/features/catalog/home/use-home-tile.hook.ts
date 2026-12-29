import { type HomeEntry, posterColors } from '@kromatv/core';
import { useWatched } from '#tv/shared/providers/watched.component';
import { expectFilm } from '#tv/features/catalog/full-item';
import { useClient, useNav } from '#tv/shared/navigation/router';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';

interface HomeTile {
  title: string;
  tint: [string, string];
  watched: boolean;
  progress: number | null;
  onPress: () => void;
  onLongPress: () => void;
  onFocus: () => void;
}

/** What a home tile says and does for its entry, whichever card draws it: OK
 * opens the title's page and a held OK hands the title to `onHold`. */
export function useHomeTile(onHold: (title: HeldTitle) => void): (entry: HomeEntry) => HomeTile {
  const client = useClient();
  const nav = useNav();
  const { go, expect } = nav;
  const { has: isWatched } = useWatched();
  return (entry) => {
    if (entry.type === 'show') {
      const { show } = entry;
      return {
        title: show.title,
        tint: posterColors(show.id),
        watched: isWatched(show.id),
        progress: show.progress == null ? null : show.progress / 100,
        onPress: () => go('show', { show }),
        onLongPress: () => onHold({ kind: 'show', item: show }),
        onFocus: () => expect('show', { show }),
      };
    }
    const { item } = entry;
    return {
      title: item.title,
      tint: posterColors(item.id),
      watched: isWatched(item.id),
      progress: null,
      onPress: () => go('movie', { item }),
      onLongPress: () => onHold({ kind: 'movie', item }),
      onFocus: () => expectFilm(nav, client, item),
    };
  };
}

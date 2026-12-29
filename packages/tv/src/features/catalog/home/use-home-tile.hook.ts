import type { KromaClient } from '@kromatv/client';
import { type HomeEntry, posterColors } from '@kromatv/core';
import { useWatched } from '#tv/shared/providers/watched.component';
import { expectFilm } from '#tv/features/catalog/full-item';
import { type TvNav, useClient, useNav } from '#tv/shared/navigation/router';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';

export interface HomeTile {
  title: string;
  tint: [string, string];
  watched: boolean;
  progress: number | null;
  onPress: () => void;
  onLongPress: () => void;
  onFocus: () => void;
}

const heldFrom = (entry: HomeEntry): HeldTitle =>
  entry.type === 'show' ? { kind: 'show', item: entry.show } : { kind: 'movie', item: entry.item };

function expectTitle(nav: TvNav, client: KromaClient, entry: HomeEntry): void {
  if (entry.type === 'show') {
    nav.expect('show', { show: entry.show });
  } else {
    expectFilm(nav, client, entry.item);
  }
}

const progressOf = (entry: HomeEntry): number | null =>
  entry.type === 'show' && entry.show.progress != null ? entry.show.progress / 100 : null;

/** What a home tile says and does for its entry, whichever card draws it: OK
 * opens the title's page and a held OK hands the title to `onHold`. */
export function useHomeTile(onHold: (title: HeldTitle) => void): (entry: HomeEntry) => HomeTile {
  const nav = useNav();
  const client = useClient();
  const { has: isWatched } = useWatched();
  return (entry) => {
    const held = heldFrom(entry);
    const { id, title } = held.item;
    return {
      title,
      tint: posterColors(id),
      watched: isWatched(id),
      progress: progressOf(entry),
      onPress: () =>
        entry.type === 'show'
          ? nav.go('show', { show: entry.show })
          : nav.go('movie', { item: entry.item }),
      onLongPress: () => onHold(held),
      onFocus: () => expectTitle(nav, client, entry),
    };
  };
}

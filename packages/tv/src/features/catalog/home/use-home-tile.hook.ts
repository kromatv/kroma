import type { KromaClient } from '@kromatv/client';
import { entryBackdrop, type HomeEntry, posterColors } from '@kromatv/core';
import { useFlag } from '@kromatv/core/react';
import { usePrefetchAtRest } from '@kromatv/ui/kit';
import { useWatched } from '#tv/shared/providers/watched.component';
import { expectFilm } from '#tv/features/catalog/full-item';
import { type TvNav, useClient, useNav } from '#tv/shared/navigation/router';
import { STAGE_W } from '#tv/shared/stage';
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

const REST_MS = 250;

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
 * opens the title's page and a held OK hands the title to `onHold`. The picture
 * of that page is fetched once the focus rests on the tile. */
export function useHomeTile(onHold: (title: HeldTitle) => void): (entry: HomeEntry) => HomeTile {
  const nav = useNav();
  const client = useClient();
  const grows = useFlag('newTv');
  const fetchAhead = usePrefetchAtRest(REST_MS);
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
      onFocus: () => {
        fetchAhead(grows ? entryBackdrop(client, entry, STAGE_W) : null);
        expectTitle(nav, client, entry);
      },
    };
  };
}

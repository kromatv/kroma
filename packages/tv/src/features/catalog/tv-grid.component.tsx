import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { useCallback } from 'react';
import type { BrowseKind } from '#tv/features/catalog/browse/browse-entries';
import { BrowseEmpty } from '#tv/features/catalog/browse/browse-empty.component';
import { BrowseFilters } from '#tv/features/catalog/browse/browse-filters.component';
import { BrowseHeader } from '#tv/features/catalog/browse/browse-header.component';
import { EntryGridScreen } from '#tv/features/catalog/browse/entry-grid-screen.component';
import { useBrowseSection } from '#tv/features/catalog/browse/use-browse-section.hook';
import { type TileFace, useEntryGrid } from '#tv/features/catalog/browse/use-entry-grid.hook';
import { useParams } from '#tv/shared/navigation/router';
import { useWatched } from '#tv/shared/providers/watched.component';

const LABEL_KEY: Record<BrowseKind, MessageKey> = {
  films: 'nav.films',
  series: 'nav.series',
  mylist: 'nav.myList',
};

function useTileFace(): TileFace {
  const t = useT();
  const { has: isWatched } = useWatched();
  return useCallback<TileFace>(
    ({ kind, item }) => ({
      overline: t(kind === 'show' ? 'content.series' : 'content.film'),
      watched: isWatched(item.id),
    }),
    [t, isWatched],
  );
}

/** Full-screen catalogue browse for one section (Films / Séries / Ma liste). */
export function TvGrid() {
  const { kind } = useParams('grid');
  const t = useT();
  const { hasItems, entries, filters } = useBrowseSection(kind);
  const grid = useEntryGrid(entries, kind, useTileFace());
  const listEmpty = (
    <BrowseEmpty
      icon="bookmark"
      title={t('content.myListEmpty')}
      hint={t('content.myListEmptyHint')}
    />
  );

  return (
    <EntryGridScreen
      grid={grid}
      header={
        <>
          <BrowseHeader
            label={t(LABEL_KEY[kind])}
            count={hasItems ? entries.length : null}
            focused={grid.focused}
          />
          {hasItems ? <BrowseFilters {...filters} /> : null}
        </>
      }
      empty={kind === 'mylist' && entries.length === 0 ? listEmpty : null}
    />
  );
}

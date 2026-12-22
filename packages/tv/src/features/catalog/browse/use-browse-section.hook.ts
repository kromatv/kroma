import { collectGenres, type SortMode } from '@kromatv/core';
import { useCallback, useMemo, useState } from 'react';
import {
  type BrowseKind,
  narrowEntries,
  sectionEntries,
} from '#tv/features/catalog/browse/browse-entries';
import type { BrowseFiltersProps } from '#tv/features/catalog/browse/browse-filters.component';
import type { CatalogEntry } from '#tv/features/catalog/home/ambient-backdrop.component';
import { useLanguageFilters } from '#tv/features/catalog/browse/use-language-filters.hook';
import { useConnection } from '#tv/shared/providers/connection';
import { useMyList } from '#tv/shared/providers/mylist.component';

/** One browse section: whether it holds anything, the entries its filters
 * keep, and those filters. The next section keeps the order picked and starts
 * with no genre and no language. */
export interface BrowseSection {
  hasItems: boolean;
  entries: CatalogEntry[];
  filters: BrowseFiltersProps;
}

interface PickedGenre {
  kind: BrowseKind;
  genre: string | undefined;
}

export function useBrowseSection(kind: BrowseKind): BrowseSection {
  const { movies, shows } = useConnection();
  const { has } = useMyList();
  const [sort, setSort] = useState<SortMode>('added');
  const [picked, setPicked] = useState<PickedGenre | null>(null);
  const genre = picked?.kind === kind ? picked.genre : undefined;
  const onGenre = useCallback((next?: string) => setPicked({ kind, genre: next }), [kind]);

  const section = useMemo(
    () => sectionEntries(kind, { movies, shows }, has),
    [kind, movies, shows, has],
  );
  const titles = useMemo(() => section.map(({ item }) => item), [section]);
  const genres = useMemo(() => collectGenres(titles), [titles]);
  const { filter: languages, chips } = useLanguageFilters(titles, kind);
  const entries = useMemo(
    () => narrowEntries(section, { genre, languages, sort }),
    [section, genre, languages, sort],
  );

  return {
    hasItems: section.length > 0,
    entries,
    filters: { sort, onSort: setSort, genres, genre, onGenre, languages: chips },
  };
}

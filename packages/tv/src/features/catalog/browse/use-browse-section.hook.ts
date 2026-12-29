import type { SortMode } from '@kromatv/core';
import { useMemo, useState } from 'react';
import {
  type BrowseKind,
  narrowEntries,
  sectionLibrary,
} from '#tv/features/catalog/browse/browse-entries';
import type { BrowseFiltersProps } from '#tv/features/catalog/browse/browse-filters.component';
import type { CatalogEntry } from '#tv/features/catalog/home/ambient-backdrop.component';
import { useLanguageFilters } from '#tv/features/catalog/browse/use-language-filters.hook';
import { useSectionLibrary } from '#tv/features/catalog/browse/use-section-library.hook';
import { useConnection } from '#tv/shared/providers/connection';
import { useMyList } from '#tv/shared/providers/mylist.component';

/** One browse section: whether it holds anything, the entries its filters
 * keep, and those filters. The next section keeps the order picked and starts
 * with no library, no genre and no language, and so does another library with
 * the last two. */
export interface BrowseSection {
  hasItems: boolean;
  entries: CatalogEntry[];
  filters: BrowseFiltersProps;
}

interface PickedGenre {
  section: string;
  genre: string | undefined;
}

export function useBrowseSection(kind: BrowseKind): BrowseSection {
  const { movies, shows } = useConnection();
  const { has } = useMyList();
  const [sort, setSort] = useState<SortMode>('added');
  const [picked, setPicked] = useState<PickedGenre | null>(null);

  const held = sectionLibrary(kind, { movies, shows }, has);
  const all = useMemo(() => [...held.movies, ...held.shows], [held]);
  const { filter: library, titles, section } = useSectionLibrary(kind, all);
  const genre = picked?.section === section ? picked.genre : undefined;
  const onGenre = (next?: string) => setPicked({ section, genre: next });
  const { filter: languages, chips } = useLanguageFilters(titles, section);
  const entries = narrowEntries(held, { library: library.value, genre, languages, sort });

  return {
    hasItems: all.length > 0,
    entries,
    filters: { library, sort, onSort: setSort, titles, genre, onGenre, languages: chips },
  };
}

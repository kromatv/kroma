import { collectGenres, collectLanguages, type Sortable, type Spoken } from '@kromatv/core';
import { type RefObject, useMemo } from 'react';
import { BrowseBar } from '#web/features/catalog/browse/browse-bar.component';
import {
  type BrowseSearch,
  browseSort,
  type MoveSearch,
} from '#web/features/catalog/browse/browse-search';
import { LanguageSelect } from '#web/features/catalog/browse/language-select.component';

interface SearchControls {
  items: readonly (Sortable & Spoken)[];
  search: BrowseSearch;
  onSearch: MoveSearch;
}

export interface BrowseControlsProps extends SearchControls {
  innerRef: RefObject<HTMLDivElement | null>;
  reserve: number;
}

/** The bar over a catalogue grid, offering the genres and the languages the
 * whole catalogue holds and writing each pick to the url. */
export function BrowseControls({
  innerRef,
  reserve,
  items,
  search,
  onSearch,
}: Readonly<BrowseControlsProps>) {
  const genres = useMemo(() => collectGenres(items), [items]);
  const filters = useLanguageFilters({ items, search, onSearch });
  return (
    <BrowseBar
      innerRef={innerRef}
      reserve={reserve}
      sort={browseSort(search)}
      onSort={(sort) => onSearch({ sort })}
      genres={genres}
      genre={search.genre}
      onGenre={(genre) => onSearch({ genre })}
      filters={filters}
    />
  );
}

function useLanguageFilters({ items, search, onSearch }: SearchControls) {
  const heard = useMemo(() => collectLanguages(items, 'audio'), [items]);
  const read = useMemo(() => collectLanguages(items, 'subtitles'), [items]);
  if (heard.length + read.length === 0) {
    return undefined;
  }
  return (
    <>
      <LanguageSelect
        stream="audio"
        languages={heard}
        value={search.audio}
        onValueChange={(audio) => onSearch({ audio })}
      />
      <LanguageSelect
        stream="subtitles"
        languages={read}
        value={search.subtitles}
        onValueChange={(subtitles) => onSearch({ subtitles })}
      />
    </>
  );
}

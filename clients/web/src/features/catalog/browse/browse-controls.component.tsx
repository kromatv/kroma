import { collectGenres, collectLanguages, type Spoken } from '@kromatv/core';
import { type RefObject, useMemo } from 'react';
import { BrowseBar } from '#web/features/catalog/browse/browse-bar.component';
import {
  type BrowseSearch,
  browseSort,
  type MoveSearch,
} from '#web/features/catalog/browse/browse-search';
import { GenreSelect, type GenreTitle } from '#web/features/catalog/browse/genre-select.component';
import { GenreStrip } from '#web/features/catalog/browse/genre-strip.component';
import { LanguageSelect } from '#web/features/catalog/browse/language-select.component';

interface SearchControls {
  items: readonly (GenreTitle & Spoken)[];
  search: BrowseSearch;
  onSearch: MoveSearch;
}

export interface BrowseControlsProps extends SearchControls {
  innerRef: RefObject<HTMLDivElement | null>;
  reserve: number;
}

/** The bar over a catalogue grid, offering the genres and the languages the
 * whole catalogue holds and writing each pick to the url. */
export function BrowseControls(props: Readonly<BrowseControlsProps>) {
  const { innerRef, reserve, search, onSearch } = props;
  const genres = genreFilters(props);
  const languages = useLanguageFilters(props);
  return (
    <BrowseBar
      innerRef={innerRef}
      reserve={reserve}
      sort={browseSort(search)}
      onSort={(sort) => onSearch({ sort })}
      chips={genres?.chips}
      filters={
        <>
          {genres?.select}
          {languages}
        </>
      }
    />
  );
}

function genreFilters({ items, search, onSearch }: SearchControls) {
  const genres = collectGenres(items);
  if (genres.length === 0) {
    return null;
  }
  const { genre } = search;
  const onGenre = (next: string | undefined) => onSearch({ genre: next });
  const onClear = () => onGenre(undefined);
  return {
    chips: <GenreStrip genres={genres} genre={genre} onGenre={onGenre} />,
    select: <GenreSelect titles={items} genre={genre} onGenre={onGenre} onClear={onClear} />,
  };
}

function useLanguageFilters({ items, search, onSearch }: SearchControls) {
  const heard = collectLanguages(items, 'audio');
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

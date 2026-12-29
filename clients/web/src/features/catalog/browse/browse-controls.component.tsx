import type { LibraryId } from '@kromatv/client/media';
import type { Shelf, Spoken } from '@kromatv/core';
import type { RefObject } from 'react';
import { BrowseBar } from '#web/features/catalog/browse/browse-bar.component';
import {
  type BrowseSearch,
  browseSort,
  type MoveSearch,
} from '#web/features/catalog/browse/browse-search';
import { genresOf, languagesOf } from '#web/features/catalog/browse/browse-tallies';
import { GenreSelect, type GenreTitle } from '#web/features/catalog/browse/genre-select.component';
import { GenreStrip } from '#web/features/catalog/browse/genre-strip.component';
import { LanguageSelect } from '#web/features/catalog/browse/language-select.component';
import { LibrarySelect } from '#web/features/catalog/browse/library-select.component';

const UNFILTERED = { genre: undefined, audio: undefined, subtitles: undefined };

interface SearchControls {
  items: readonly (GenreTitle & Spoken)[];
  search: BrowseSearch;
  onSearch: MoveSearch;
}

export interface BrowseControlsProps extends SearchControls {
  innerRef: RefObject<HTMLDivElement | null>;
  reserve: number;
  shelves: readonly Shelf[];
  picked: LibraryId | undefined;
}

/** The bar over a catalogue grid, offering its libraries, then the genres and
 * the languages of the one picked, and writing each pick to the url. Another
 * library starts with no genre and no language. */
export function BrowseControls(props: Readonly<BrowseControlsProps>) {
  const { innerRef, reserve, shelves, picked, search, onSearch } = props;
  const genres = genreFilters(props);
  const languages = languageFilters(props);
  return (
    <BrowseBar
      innerRef={innerRef}
      reserve={reserve}
      sort={browseSort(search)}
      onSort={(sort) => onSearch({ sort })}
      chips={genres?.chips}
      filters={
        <>
          <LibrarySelect
            shelves={shelves}
            value={picked}
            onValueChange={(library) => onSearch({ ...UNFILTERED, library })}
          />
          {genres?.select}
          {languages}
        </>
      }
    />
  );
}

function genreFilters({ items, search, onSearch }: SearchControls) {
  const genres = genresOf(items);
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

function languageFilters({ items, search, onSearch }: SearchControls) {
  const spoken = languagesOf(items);
  if (spoken.audio.length + spoken.subtitles.length === 0) {
    return undefined;
  }
  return (
    <>
      <LanguageSelect
        stream="audio"
        languages={spoken.audio}
        value={search.audio}
        onValueChange={(audio) => onSearch({ audio })}
      />
      <LanguageSelect
        stream="subtitles"
        languages={spoken.subtitles}
        value={search.subtitles}
        onValueChange={(subtitles) => onSearch({ subtitles })}
      />
    </>
  );
}

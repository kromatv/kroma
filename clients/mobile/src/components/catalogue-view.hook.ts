import type { LibraryId, MediaCard, ShowCard } from '@kromatv/client/media';
import {
  collectGenres,
  type LanguageFilter,
  languagesByStream,
  letterMarks,
  pickedShelf,
  shelvesOf,
  type SortMode,
  sortTitles,
  titleLetter,
} from '@kromatv/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { narrowCatalogue } from '#mobile/lib/catalogue-filter';
import { useClient } from '#mobile/lib/session';

export type CatalogueTitle = MediaCard | ShowCard;

export type CatalogueView = ReturnType<typeof useCatalogueView>;

const named = <T extends CatalogueTitle>(entry: T): T =>
  Object.assign({}, entry, { title: entry.metadata?.title ?? entry.title });

/** A catalogue tab as it is asked for: how it is sorted, the library, the genre
 *  and the languages it is narrowed to, and the titles that leaves, `kept` as the
 *  server lists them and `titles` in order. Another library starts with no genre
 *  and no language. Titles sort and file under the name on their card, not under
 *  the scanned file's. */
export function useCatalogueView(entries: readonly CatalogueTitle[]) {
  const [sort, setSort] = useState<SortMode>('added');
  const { picks, shelf, ...filters } = useCatalogueFilters(entries);
  const titled = (shelf?.titles ?? entries).map(named);
  const kept = narrowCatalogue(titled, picks.genre, picks.spoken);
  const titles = sortTitles(kept, sort);
  return {
    ...filters,
    sort,
    setSort,
    library: shelf,
    genre: collectGenres(titled).find(({ slug }) => slug === picks.genre) ?? null,
    titled,
    spoken: picks.spoken,
    streams: languagesByStream(titled),
    kept,
    titles,
    marks: sort === 'title' ? letterMarks(titles) : [],
    letters: new Set(kept.map(({ title }) => titleLetter(title))),
  };
}

interface Picks {
  library?: LibraryId;
  genre: string | null;
  spoken: LanguageFilter;
}

const NO_PICKS: Picks = { genre: null, spoken: {} };

function useCatalogueFilters(entries: readonly CatalogueTitle[]) {
  const [picks, setPicks] = useState(NO_PICKS);
  const { data: libraries } = useQuery(useClient().query.media.libraries());
  const shelves = shelvesOf(entries, libraries ?? []);
  return {
    picks,
    shelves,
    shelf: pickedShelf(shelves, picks.library),
    setLibrary: (library: LibraryId | undefined) => setPicks({ ...NO_PICKS, library }),
    setGenre: (genre: string | null) => setPicks((was) => ({ ...was, genre })),
    setSpoken: (spoken: LanguageFilter) =>
      setPicks((was) => ({ ...was, spoken: { ...was.spoken, ...spoken } })),
  };
}

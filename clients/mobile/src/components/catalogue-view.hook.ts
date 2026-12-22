import type { MediaCard, ShowCard } from '@kromatv/client/media';
import {
  collectGenres,
  type LanguageFilter,
  languagesByStream,
  letterMarks,
  type SortMode,
  sortTitles,
  titleLetter,
} from '@kromatv/core';
import { useState } from 'react';
import { narrowCatalogue } from '#mobile/lib/catalogue-filter';

export type CatalogueTitle = MediaCard | ShowCard;

export type CatalogueView = ReturnType<typeof useCatalogueView>;

const MAX_GENRES = 14;

/** A catalogue tab as it is asked for: how it is sorted, the genre and the
 *  languages it is narrowed to, and the titles that leaves, `kept` as the server
 *  lists them and `titles` in order. They sort and file under the name on their
 *  card, not under the scanned file's. */
export function useCatalogueView(entries: readonly CatalogueTitle[]) {
  const [sort, setSort] = useState<SortMode>('added');
  const [genre, setGenre] = useState<string | null>(null);
  const [spoken, setSpoken] = useState<LanguageFilter>({});
  const titled = entries.map((entry) =>
    Object.assign({}, entry, { title: entry.metadata?.title ?? entry.title }),
  );
  const kept = narrowCatalogue(titled, genre, spoken);
  const titles = sortTitles(kept, sort);
  return {
    sort,
    setSort,
    genre,
    setGenre,
    genres: collectGenres(titled).slice(0, MAX_GENRES),
    spoken,
    setSpoken,
    streams: languagesByStream(titled),
    kept,
    titles,
    marks: sort === 'title' ? letterMarks(titles) : [],
    letters: new Set(kept.map(({ title }) => titleLetter(title))),
  };
}

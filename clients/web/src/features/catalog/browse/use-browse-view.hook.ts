import {
  type LetterMark,
  letterMarks,
  type Sortable,
  type SortMode,
  type Spoken,
  sortTitles,
  titleLetter,
} from '@kromatv/core';
import { useMemo } from 'react';
import { filterTitles } from '#web/features/catalog/browse/browse-filter';
import { type BrowseSearch, browseSort } from '#web/features/catalog/browse/browse-search';

const NO_MARKS: readonly LetterMark[] = [];

/** What a browse page draws of a catalogue: the `titles` its filters keep, in
 * `sort` order, and the same ones as the catalogue orders them in `kept`.
 * `marks` says where each letter starts, and is empty in any order but the
 * title's. */
export interface BrowseView<T> {
  sort: SortMode;
  kept: readonly T[];
  titles: T[];
  marks: readonly LetterMark[];
  letters: ReadonlySet<string>;
}

/** The titles of `items` the url's `search` keeps, in the order it asks for. */
export function useBrowseView<T extends Sortable & Spoken>(
  items: readonly T[],
  search: BrowseSearch,
): BrowseView<T> {
  const sort = browseSort(search);
  const { genre, audio, subtitles } = search;
  const kept = useMemo(
    () => filterTitles(items, { genre, audio, subtitles }),
    [items, genre, audio, subtitles],
  );
  const titles = useMemo(() => sortTitles(kept, sort), [kept, sort]);
  const marks = useMemo(() => (sort === 'title' ? letterMarks(titles) : NO_MARKS), [titles, sort]);
  const letters = useMemo(() => new Set(kept.map(({ title }) => titleLetter(title))), [kept]);
  return { sort, kept, titles, marks, letters };
}

import {
  type LetterMark,
  letterMarks,
  type Sortable,
  type SortMode,
  type Spoken,
  sortTitles,
  titleLetter,
} from '@kromatv/core';
import { filterTitles } from '#web/features/catalog/browse/browse-filter';
import { type BrowseSearch, browseSort } from '#web/features/catalog/browse/browse-search';
import { featuredTitles } from '#web/features/catalog/browse/featured-titles';
import type { MovieCardView, ShowCardView } from '#web/shared/lib/connection/api';
import { oncePerList } from '#web/shared/lib/once-per-list';

/** A title a browse page lists. */
export type Browsable = Sortable & Spoken & { id: string; backdrop: string | null };

/** What a browse page draws of a catalogue: the `titles` its filters keep, in
 * `sort` order, and those of them whose artwork stands behind the heading.
 * `marks` says where each letter starts, and is empty in any order but the
 * title's. */
export interface BrowseView<T> {
  sort: SortMode;
  titles: T[];
  featured: readonly T[];
  marks: readonly LetterMark[];
  letters: ReadonlySet<string>;
}

/** The titles of `items` the url's `search` keeps, in the order it asks for. */
export type ViewOf<T> = (items: readonly T[], search: BrowseSearch) => BrowseView<T>;

const MOST_VIEWS = 8;
const NO_MARKS: readonly LetterMark[] = [];

function draw<T extends Browsable>(items: readonly T[], search: BrowseSearch): BrowseView<T> {
  const sort = browseSort(search);
  const { genre, audio, subtitles } = search;
  const kept = filterTitles(items, { genre, audio, subtitles });
  const titles = sortTitles(kept, sort);
  return {
    sort,
    titles,
    featured: featuredTitles(kept),
    marks: sort === 'title' ? letterMarks(titles) : NO_MARKS,
    letters: new Set(kept.map(({ title }) => titleLetter(title))),
  };
}

/** The views of one kind of title, each worked out once for the catalogue it is
 * of: whoever points at a page has its view ready before it opens. */
export function browseViews<T extends Browsable>(): ViewOf<T> {
  const viewsOf = oncePerList((_items: readonly T[]) => new Map<string, BrowseView<T>>());
  return (items, search) => {
    const views = viewsOf(items);
    const { genre, audio, subtitles } = search;
    const asked = JSON.stringify([browseSort(search), genre, audio, subtitles]);
    const held = views.get(asked);
    if (held) {
      return held;
    }
    if (views.size >= MOST_VIEWS) {
      views.clear();
    }
    const view = draw(items, search);
    views.set(asked, view);
    return view;
  };
}

export const filmsIn = browseViews<MovieCardView>();

export const showsIn = browseViews<ShowCardView>();

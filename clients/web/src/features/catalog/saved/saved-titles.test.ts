import type { DiscoverEntry } from '@kromatv/client/discovery';
import { describe, expect, it } from 'vitest';
import {
  featuredSavedTitle,
  filterSavedTitles,
  isSavedKind,
  isSavedSort,
  isSavedTab,
  type SavedTitle,
  savedFacets,
  sortSavedTitles,
} from './saved-titles';

const ENTRY: DiscoverEntry = {
  kind: 'movie',
  tmdbId: 1,
  title: 'Zulu',
  year: null,
  posterUrl: null,
  backdropUrl: null,
  overview: null,
  rating: null,
  inLibrary: false,
  localId: null,
  requestId: null,
  requestStatus: null,
  requestProgress: null,
};

function title(over: Partial<SavedTitle> & { key: string }): SavedTitle {
  return {
    kind: 'movie',
    title: over.key,
    year: null,
    rating: null,
    backdrop: null,
    available: true,
    source: { from: 'discover', entry: ENTRY },
    ...over,
  };
}

const keysOf = (titles: readonly SavedTitle[]) => titles.map((one) => one.key);

describe('the search params of a saved list', () => {
  it('takes only what its own controls offer', () => {
    const typed = ['title', 'watched', 'show', 'bogus', undefined, 3];

    expect(typed.filter(isSavedSort)).toEqual(['title']);
    expect(typed.filter(isSavedTab)).toEqual(['watched']);
    expect(typed.filter(isSavedKind)).toEqual(['show']);
  });
});

describe('savedFacets', () => {
  it('counts each kind and how many are not in the library', () => {
    const titles = [
      title({ key: 'a' }),
      title({ key: 'b', kind: 'show' }),
      title({ key: 'c', available: false }),
    ];

    expect(savedFacets(titles)).toEqual({ total: 3, movies: 2, shows: 1, unavailable: 1 });
  });

  it('has nothing to count in an empty list', () => {
    expect(savedFacets([])).toEqual({ total: 0, movies: 0, shows: 0, unavailable: 0 });
  });
});

describe('filterSavedTitles', () => {
  const titles = [
    title({ key: 'here-movie' }),
    title({ key: 'here-show', kind: 'show' }),
    title({ key: 'wanted-movie', available: false }),
    title({ key: 'wanted-show', kind: 'show', available: false }),
  ];

  it('keeps everything when no facet is picked', () => {
    const kept = filterSavedTitles(titles, { kind: 'all', unavailableOnly: false });

    expect(keysOf(kept)).toEqual(['here-movie', 'here-show', 'wanted-movie', 'wanted-show']);
  });

  it('narrows to one kind', () => {
    const kept = filterSavedTitles(titles, { kind: 'show', unavailableOnly: false });

    expect(keysOf(kept)).toEqual(['here-show', 'wanted-show']);
  });

  it('narrows kind and availability together', () => {
    const kept = filterSavedTitles(titles, { kind: 'movie', unavailableOnly: true });

    expect(keysOf(kept)).toEqual(['wanted-movie']);
  });
});

describe('sortSavedTitles', () => {
  const titles = [
    title({ key: 'newest', title: 'Zulu', year: 1964, rating: 7.4 }),
    title({ key: 'middle', title: 'Alien', year: 1979, rating: 8.5 }),
    title({ key: 'oldest', title: 'Marnie', year: 1964, rating: 7.1 }),
  ];

  it('leaves the saved order alone under recent', () => {
    expect(keysOf(sortSavedTitles(titles, 'recent'))).toEqual(['newest', 'middle', 'oldest']);
  });

  it('orders by title, year and rating', () => {
    expect(keysOf(sortSavedTitles(titles, 'title'))).toEqual(['middle', 'oldest', 'newest']);
    expect(keysOf(sortSavedTitles(titles, 'rating'))).toEqual(['middle', 'newest', 'oldest']);
    expect(keysOf(sortSavedTitles(titles, 'year'))).toEqual(['middle', 'newest', 'oldest']);
  });

  it('keeps the saved order between titles a mode cannot tell apart', () => {
    const undated = [title({ key: 'first' }), title({ key: 'second' })];

    expect(keysOf(sortSavedTitles(undated, 'year'))).toEqual(['first', 'second']);
  });

  it('puts a title with no year or no rating last', () => {
    const partial = [
      title({ key: 'known', year: 1950, rating: 0.5 }),
      title({ key: 'unknown' }),
      title({ key: 'newer', year: 1960, rating: 0.7 }),
    ];

    expect(keysOf(sortSavedTitles(partial, 'year'))).toEqual(['newer', 'known', 'unknown']);
    expect(keysOf(sortSavedTitles(partial, 'rating'))).toEqual(['newer', 'known', 'unknown']);
  });

  it('leaves the list it was handed untouched', () => {
    sortSavedTitles(titles, 'title');

    expect(keysOf(titles)).toEqual(['newest', 'middle', 'oldest']);
  });
});

describe('featuredSavedTitle', () => {
  it('picks the best-rated title that has artwork', () => {
    const titles = [
      title({ key: 'unrated', backdrop: 'a.jpg' }),
      title({ key: 'best-without-art', rating: 9.1 }),
      title({ key: 'best-with-art', rating: 8.2, backdrop: 'b.jpg' }),
    ];

    expect(featuredSavedTitle(titles)?.key).toBe('best-with-art');
  });

  it.each([
    ['the first of two rated the same', [8, 8], 'first'],
    ['the first of two rated zero', [0, 0], 'first'],
    ['the first of two unrated', [null, null], 'first'],
    ['one rated zero over an unrated one', [null, 0], 'second'],
    ['one rated low over an unrated one', [0.5, null], 'first'],
  ])('picks %s', (_, [first = null, second = null], picked) => {
    const titles = [
      title({ key: 'first', rating: first, backdrop: 'a.jpg' }),
      title({ key: 'second', rating: second, backdrop: 'b.jpg' }),
    ];

    expect(featuredSavedTitle(titles)?.key).toBe(picked);
  });

  it('has nothing to feature when no title has artwork', () => {
    expect(featuredSavedTitle([title({ key: 'a' })])).toBeUndefined();
  });
});

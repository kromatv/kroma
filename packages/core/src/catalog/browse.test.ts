import type { Metadata } from '@kromatv/client/media';
import { describe, expect, it, vi } from 'vitest';
import {
  collectGenres,
  compareTitles,
  hasGenre,
  isSortMode,
  letterMarks,
  SORT_MODES,
  type Sortable,
  sortTitles,
  titleLetter,
} from './browse';
import { genreLabel } from './genre';
import { createTranslator } from '../i18n/i18n';

function title(p: {
  title: string;
  year?: number | null;
  addedAt?: string;
  rating?: number | null;
  releaseDate?: string | null;
  genres?: string[];
  tmdbGenreIds?: number[];
}): Sortable {
  const {
    title: name,
    year = null,
    addedAt = '2020-01-01T00:00:00Z',
    rating,
    releaseDate,
    genres,
    tmdbGenreIds,
  } = p;
  const meta =
    rating === undefined && releaseDate === undefined && genres === undefined
      ? null
      : ({ rating, releaseDate, genres: genres ?? [], tmdbGenreIds } as unknown as Metadata);
  return { title: name, year, addedAt, metadata: meta };
}

describe('isSortMode', () => {
  it('accepts the known modes and rejects anything else', () => {
    expect(isSortMode('added')).toBe(true);
    expect(isSortMode('rating')).toBe(true);
    expect(isSortMode('nope')).toBe(false);
    expect(isSortMode(undefined)).toBe(false);
  });
});

describe('sortTitles', () => {
  it('does not mutate the input array', () => {
    const items = [title({ title: 'B' }), title({ title: 'A' })];
    const before = [...items];
    sortTitles(items, 'title');
    expect(items).toEqual(before);
  });

  it('sorts by title A→Z', () => {
    const items = [title({ title: 'Csorted' }), title({ title: 'Asorted' }), title({ title: 'B' })];
    expect(sortTitles(items, 'title').map((t) => t.title)).toEqual(['Asorted', 'B', 'Csorted']);
  });

  it('files an accent and a small letter beside the plain capital', () => {
    const items = ['Fargo', 'élite', 'Dune', 'Eden'].map((name) => title({ title: name }));

    const sorted = sortTitles(items, 'title');

    expect(sorted.map((t) => t.title)).toEqual(['Dune', 'Eden', 'élite', 'Fargo']);
  });

  it('compares every name with one collator', () => {
    const items = Array.from({ length: 50 }, (_, at) => title({ title: `${(at * 7) % 50}` }));
    const collator = vi.spyOn(Intl, 'Collator');
    const localeCompare = vi.spyOn(String.prototype, 'localeCompare');

    sortTitles(items, 'title');

    expect(collator).toHaveBeenCalledTimes(1);
    expect(localeCompare).not.toHaveBeenCalled();
  });

  it('reads the date of each title once', () => {
    const read = vi.fn();
    const items = Array.from({ length: 50 }, (_, at) => ({
      ...title({ title: `${at}` }),
      get addedAt() {
        read();
        return `2020-01-01T00:00:${String((at * 7) % 50).padStart(2, '0')}Z`;
      },
    }));

    sortTitles(items, 'added');

    expect(read).toHaveBeenCalledTimes(50);
  });

  it.each(SORT_MODES)('puts titles in the order compareTitles gives them by %s', (mode) => {
    const items = [
      title({ title: 'Dune', year: 1984, rating: 6.4, addedAt: '2024-02-01T00:00:00Z' }),
      title({ title: 'Dune', year: 2021, rating: 8, addedAt: '2023-02-01T00:00:00Z' }),
      title({ title: 'Alien', releaseDate: '1979-05-25', addedAt: '2024-02-01T00:00:00Z' }),
      title({ title: 'Brazil', year: 1985, rating: 8, addedAt: 'unknown' }),
      title({ title: 'Heat', releaseDate: '1979-05-25', rating: 8 }),
      title({ title: 'Up' }),
    ];

    const sorted = sortTitles(items, mode);

    expect(sorted).toEqual([...items].sort(compareTitles(mode)));
  });

  it('files a title under its sort title and keeps the name shown', () => {
    const lotr: Sortable = {
      title: 'The Lord of the Rings',
      year: null,
      addedAt: '2020-01-01T00:00:00Z',
      metadata: {
        rating: null,
        releaseDate: null,
        genres: [],
        sortTitle: 'Lord of the Rings, The',
      },
    };
    const items = [title({ title: 'Matrix' }), lotr, title({ title: 'Alien' })];

    const sorted = sortTitles(items, 'title');

    expect(sorted.map((t) => t.title)).toEqual(['Alien', 'The Lord of the Rings', 'Matrix']);
    expect(letterMarks(sorted)).toEqual([
      { letter: 'A', index: 0 },
      { letter: 'L', index: 1 },
      { letter: 'M', index: 2 },
    ]);
  });

  it('sorts by date added, most recent first', () => {
    const items = [
      title({ title: 'old', addedAt: '2019-01-01T00:00:00Z' }),
      title({ title: 'new', addedAt: '2023-05-01T00:00:00Z' }),
      title({ title: 'mid', addedAt: '2021-01-01T00:00:00Z' }),
    ];
    expect(sortTitles(items, 'added').map((t) => t.title)).toEqual(['new', 'mid', 'old']);
  });

  it('sorts by release date (newest first), preferring metadata over year', () => {
    const items = [
      title({ title: 'a', year: 2000, releaseDate: '2010-06-01' }),
      title({ title: 'b', year: 2015 }), // year fallback
      title({ title: 'c', releaseDate: '2022-01-01' }),
    ];
    expect(sortTitles(items, 'release').map((t) => t.title)).toEqual(['c', 'b', 'a']);
  });

  it('sorts titles with no release info last', () => {
    const items = [
      title({ title: 'dated', releaseDate: '2010-01-01' }),
      title({ title: 'undated' }),
    ];
    expect(sortTitles(items, 'release').map((t) => t.title)).toEqual(['dated', 'undated']);
  });

  it('puts a title of the lowest rank ahead of one with none', () => {
    const epoch = '1970-01-01T00:00:00Z';
    const none = title({ title: 'A', addedAt: 'unknown' });
    const lowest = title({ title: 'B', rating: 0, releaseDate: epoch, addedAt: epoch });

    const orders = (['added', 'release', 'rating'] as const).map((mode) =>
      sortTitles([none, lowest], mode),
    );

    expect(orders).toEqual([
      [lowest, none],
      [lowest, none],
      [lowest, none],
    ]);
  });

  it('exposes a reusable comparator via compareTitles', () => {
    const cmp = compareTitles('title');
    const items = [title({ title: 'B' }), title({ title: 'A' })];
    expect([...items].sort(cmp).map((t) => t.title)).toEqual(['A', 'B']);
  });

  it('sorts by rating (highest first) with missing ratings last, tiebroken by year', () => {
    const items = [
      title({ title: 'low', rating: 6.1 }),
      title({ title: 'none' }),
      title({ title: 'high', rating: 8.9 }),
      title({ title: 'tieOld', rating: 7, year: 1999 }),
      title({ title: 'tieNew', rating: 7, year: 2020 }),
    ];
    expect(sortTitles(items, 'rating').map((t) => t.title)).toEqual([
      'high',
      'tieNew',
      'tieOld',
      'low',
      'none',
    ]);
  });
});

describe('comparator tiebreaks', () => {
  it('breaks an identical added date on the title, and an identical title on the date', () => {
    const added = compareTitles('added');
    const a = title({ title: 'Alien', addedAt: '2020-01-01T00:00:00Z' });
    const b = title({ title: 'Brazil', addedAt: '2020-01-01T00:00:00Z' });
    expect(added(a, b)).toBeLessThan(0);
    expect(added(b, a)).toBeGreaterThan(0);

    const byTitle = compareTitles('title');
    const old = title({ title: 'Dune', addedAt: '2019-01-01T00:00:00Z' });
    const recent = title({ title: 'Dune', addedAt: '2024-01-01T00:00:00Z' });
    expect(byTitle(recent, old)).toBeLessThan(0);
    expect(byTitle(old, recent)).toBeGreaterThan(0);
  });

  it('files an undated title after a dated one, whichever side it is on', () => {
    const release = compareTitles('release');
    const dated = title({ title: 'Brazil', releaseDate: '1985-02-20' });
    const undated = title({ title: 'Alien' });
    expect(release(dated, undated)).toBe(-1);
    expect(release(undated, dated)).toBe(1);
  });

  it('breaks two undated titles, and two same-day releases, on the title', () => {
    const release = compareTitles('release');
    expect(release(title({ title: 'Alien' }), title({ title: 'Brazil' }))).toBeLessThan(0);
    const sameDay = (t: string) => title({ title: t, releaseDate: '2010-06-01' });
    expect(release(sameDay('Alien'), sameDay('Brazil'))).toBeLessThan(0);
  });

  it('files a title known by its year alone on the first day of it', () => {
    const release = compareTitles('release');
    const yearOnly = title({ title: 'Brazil', year: 1985 });
    const on = (releaseDate: string) => title({ title: 'Alien', releaseDate });
    expect(release(yearOnly, on('1985-01-02'))).toBeGreaterThan(0);
    expect(release(yearOnly, on('1984-12-31'))).toBeLessThan(0);
  });

  it('falls back to the year when the release date is unparseable', () => {
    const release = compareTitles('release');
    const broken = title({ title: 'Alien', year: 2015, releaseDate: 'unknown' });
    const older = title({ title: 'Brazil', releaseDate: '1985-02-20' });
    expect(release(broken, older)).toBeLessThan(0);
  });

  it('orders two unrated titles by year, then by title', () => {
    const rating = compareTitles('rating');
    expect(
      rating(title({ title: 'Alien', year: 1979 }), title({ title: 'Brazil', year: 1985 })),
    ).toBeGreaterThan(0);
    expect(rating(title({ title: 'Alien' }), title({ title: 'Brazil' }))).toBeLessThan(0);
  });

  it('breaks an equal rating and an equal year on the title', () => {
    const rating = compareTitles('rating');
    const a = title({ title: 'Alien', rating: 7, year: 1979 });
    const b = title({ title: 'Brazil', rating: 7, year: 1979 });
    expect(rating(a, b)).toBeLessThan(0);
    expect(rating(b, a)).toBeGreaterThan(0);
  });

  it.each(['release', 'rating'] as const)('breaks a full tie of %s on the date added', (mode) => {
    const early = title({ title: 'Same', rating: 7, addedAt: '2020-01-01T00:00:00Z' });
    const late = title({ title: 'Same', rating: 7, addedAt: '2024-01-01T00:00:00Z' });

    const sorted = sortTitles([early, late], mode);

    expect(sorted).toEqual([late, early]);
  });

  it('breaks an equal rating on the title when neither title has a year', () => {
    const rating = compareTitles('rating');
    expect(
      rating(title({ title: 'Alien', rating: 7 }), title({ title: 'Brazil', rating: 7 })),
    ).toBeLessThan(0);
  });
});

describe('collectGenres', () => {
  it('unions genres with counts, most common first then alphabetical', () => {
    const items = [
      title({ title: 'a', genres: ['Action', 'Sci-Fi'] }),
      title({ title: 'b', genres: ['Action', 'Drama'] }),
      title({ title: 'c', genres: ['Action'] }),
    ];
    expect(collectGenres(items)).toEqual([
      { slug: 'action', name: 'action', count: 3 },
      { slug: 'drama', name: 'drama', count: 1 },
      { slug: 'sci-fi', name: 'Sci-Fi', count: 1 },
    ]);
  });

  it('counts one genre once however the library spelled it', () => {
    const items = [
      title({ title: 'a', genres: ['Family'] }),
      title({ title: 'b', genres: ['Familial'] }),
    ];
    expect(collectGenres(items)).toEqual([{ slug: 'family', name: 'family', count: 2 }]);
  });

  it('names each genre from its own spelling, not the one at its old index', () => {
    const blank = collectGenres([title({ title: 'a', genres: ['  ', 'Horror'] })]);
    expect(blank).toEqual([{ slug: 'horror', name: 'horror', count: 1 }]);

    const unlisted = collectGenres([
      title({
        title: 'b',
        tmdbGenreIds: [10751, 9999, 4242],
        genres: ['Family', '!!!', 'K-Drama'],
      }),
    ]);
    expect(unlisted.find((g) => g.slug === 'k-drama')?.name).toBe('K-Drama');
  });

  it('names a genre its title gave the id of alone by its slug', () => {
    const items = [title({ title: 'a', tmdbGenreIds: [27], genres: [] })];

    expect(collectGenres(items)).toEqual([{ slug: 'horror', name: 'horror', count: 1 }]);
  });

  it('counts one genre once across the languages its titles were enriched in', () => {
    const items = [
      title({ title: 'a', tmdbGenreIds: [10751], genres: ['Family'] }),
      title({ title: 'b', tmdbGenreIds: [10751], genres: ['Familial'] }),
    ];

    expect(collectGenres(items)).toEqual([{ slug: 'family', name: 'family', count: 2 }]);
  });

  it('names a genre in the language of the reader, whatever the library was enriched in', () => {
    const [comedy] = collectGenres([
      title({ title: 'a', tmdbGenreIds: [35], genres: ['Commedia'] }),
    ]);

    expect(genreLabel(createTranslator('en'), comedy?.name ?? '')).toBe('Comedy');
  });

  it('keeps the spelling of a genre no provider lists', () => {
    const items = [title({ title: 'a', genres: ['K-Drama '] })];

    expect(collectGenres(items)).toEqual([{ slug: 'k-drama', name: 'K-Drama', count: 1 }]);
  });

  it('ignores blank/whitespace genres and titles without metadata', () => {
    const items = [title({ title: 'a', genres: ['Action', '  '] }), title({ title: 'b' })];
    expect(collectGenres(items)).toEqual([{ slug: 'action', name: 'action', count: 1 }]);
  });
});

describe('hasGenre', () => {
  const item = title({ title: 'a', genres: ['Action', 'Comedy'] });

  it('matches a carried genre (trim-tolerant)', () => {
    expect(hasGenre(item, 'Comedy')).toBe(true);
    expect(hasGenre(item, '  Action ')).toBe(true);
  });

  it('matches a title through the provider id it was stored with', () => {
    const stored = title({ title: 'a', tmdbGenreIds: [10765], genres: ['Sci-Fi & Fantasy'] });

    expect(hasGenre(stored, 'Science-Fiction & Fantastique')).toBe(true);
    expect(hasGenre(stored, 'sci-fi-fantasy')).toBe(true);
  });

  it('does not match an absent genre or a title without metadata', () => {
    expect(hasGenre(item, 'Horror')).toBe(false);
    expect(hasGenre(title({ title: 'b' }), 'Action')).toBe(false);
    expect(hasGenre(title({ title: 'b', genres: ['Drama'] }), ' ')).toBe(false);
  });
});

describe('titleLetter', () => {
  it('uppercases and folds diacritics', () => {
    expect(titleLetter('Avatar')).toBe('A');
    expect(titleLetter('école')).toBe('E');
    expect(titleLetter('Élite')).toBe('E');
  });

  it('buckets digit-led titles under #', () => {
    expect(titleLetter('24 heures chrono')).toBe('#');
    expect(titleLetter("'71")).toBe('#');
    expect(titleLetter('007 Spectre')).toBe('#');
    expect(titleLetter('9 to 5')).toBe('#');
  });

  it('skips leading punctuation, like localeCompare does', () => {
    expect(titleLetter('…And Justice for All')).toBe('A');
    expect(titleLetter('"Bonjour"')).toBe('B');
  });

  it('buckets symbol-only and non-Latin titles under #', () => {
    expect(titleLetter('')).toBe('#');
    expect(titleLetter('★')).toBe('#');
    expect(titleLetter('龍門客棧')).toBe('#');
  });
});

describe('letterMarks', () => {
  it('records the first index of each bucket, in list order', () => {
    const items = ['24', 'Amélie', 'Avatar', 'École', 'Zorro'].map((t) => title({ title: t }));
    expect(letterMarks(items)).toEqual([
      { letter: '#', index: 0 },
      { letter: 'A', index: 1 },
      { letter: 'E', index: 3 },
      { letter: 'Z', index: 4 },
    ]);
  });

  it('keeps only the first occurrence when a bucket reappears', () => {
    const items = ['1917', 'Alien', '龍門客棧'].map((t) => title({ title: t }));
    expect(letterMarks(items)).toEqual([
      { letter: '#', index: 0 },
      { letter: 'A', index: 1 },
    ]);
  });

  it('returns nothing for an empty list', () => {
    expect(letterMarks([])).toEqual([]);
  });
});

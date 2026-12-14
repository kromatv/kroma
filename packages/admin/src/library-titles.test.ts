import type { LibraryTitle } from '@kromatv/client/monitoring';
import { describe, expect, it } from 'vitest';
import { followRefs, libraryColumns, pageOf } from '#admin/library-titles';

const title = (tmdbId: number | null, nextAirDate: string | null = null): LibraryTitle => ({
  kind: 'show',
  tmdbId,
  localId: null,
  title: `Title ${tmdbId ?? 'unmatched'}`,
  year: null,
  posterUrl: null,
  addedAt: null,
  onDisk: 0,
  seasonCount: 1,
  sizeBytes: 0,
  monitored: false,
  monitoredUnits: 0,
  available: 0,
  missing: 0,
  grabbed: 0,
  airStatus: null,
  nextAirDate,
});

describe('the columns a library row has room for', () => {
  it('keeps only the title on a phone', () => {
    expect(libraryColumns('base', [title(1, '2027-01-01')])).toEqual({
      counts: false,
      extras: false,
      airing: false,
      search: false,
    });
  });

  it('adds the counts and the search on a tablet', () => {
    expect(libraryColumns('md', [title(1, '2027-01-01')])).toEqual({
      counts: true,
      extras: false,
      airing: false,
      search: true,
    });
  });

  it('shows the next air date on a wide screen only when a row has one', () => {
    expect(libraryColumns('lg', [title(1)]).airing).toBe(false);
    expect(libraryColumns('lg', [title(1), title(2, '2027-01-01')]).airing).toBe(true);
  });
});

describe('a page of library rows', () => {
  it('is one empty page when there are no rows', () => {
    expect(pageOf([], 1)).toEqual({ pageCount: 1, page: [] });
  });

  it('holds a page past the last within the pages there are', () => {
    const rows = Array.from({ length: 120 }, (_, index) => index);

    const { pageCount, page } = pageOf(rows, 9);

    expect(pageCount).toBe(3);
    expect(page).toEqual(rows.slice(100));
  });
});

describe('the titles a bulk follow sends', () => {
  it('leaves out a title no provider matched', () => {
    expect(followRefs([title(7), title(null), title(9)])).toEqual([
      { kind: 'show', tmdbId: 7 },
      { kind: 'show', tmdbId: 9 },
    ]);
  });
});

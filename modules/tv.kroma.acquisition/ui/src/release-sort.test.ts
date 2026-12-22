import type { ScoredReleaseView } from '@kromatv/client/requests';
import { describe, expect, it } from 'vitest';
import { releaseSortOf, sortReleases, targetLabel } from './release-sort';

function release(over: Partial<ScoredReleaseView>): ScoredReleaseView {
  return {
    title: 'R',
    guid: 'g',
    protocol: 'torrent',
    indexerId: 'i' as ScoredReleaseView['indexerId'],
    indexerName: 'Indexer',
    sizeBytes: null,
    seeders: null,
    leechers: null,
    publishedAt: null,
    target: 'movie',
    season: null,
    episodes: null,
    score: 0,
    breakdown: [],
    rejected: null,
    flags: [],
    grabbable: true,
    upgrade: false,
    detailsUrl: null,
    formats: [],
    ...over,
  };
}

describe('sortReleases', () => {
  it('ranks by the chosen column, best first', () => {
    const list = [
      release({ guid: 'low', score: 10, sizeBytes: 900, seeders: 1 }),
      release({ guid: 'high', score: 90, sizeBytes: 100, seeders: 50 }),
    ];
    expect(sortReleases(list, 'score').map((r) => r.guid)).toEqual(['high', 'low']);
    expect(sortReleases(list, 'size').map((r) => r.guid)).toEqual(['low', 'high']);
    expect(sortReleases(list, 'seeders').map((r) => r.guid)).toEqual(['high', 'low']);
  });

  it('ranks a score of zero above a loss', () => {
    const list = [release({ guid: 'loss', score: -5 }), release({ guid: 'zero', score: 0 })];

    expect(sortReleases(list, 'score').map((r) => r.guid)).toEqual(['zero', 'loss']);
  });

  it('sorts by publication date when asked', () => {
    const list = [
      release({ guid: 'old', publishedAt: '2024-01-01T00:00:00Z' }),
      release({ guid: 'new', publishedAt: '2026-01-01T00:00:00Z' }),
    ];
    expect(sortReleases(list, 'date').map((r) => r.guid)).toEqual(['new', 'old']);
  });

  it('keeps rejected releases last whatever the column', () => {
    // They carry no score, so ranking them among the accepted would put an
    // unusable release at the top of a size or seeders sort.
    const list = [
      release({ guid: 'rejected', score: null, sizeBytes: 9000, seeders: 999 }),
      release({ guid: 'ok', score: 5, sizeBytes: 1, seeders: 1 }),
    ];
    for (const sort of ['score', 'size', 'seeders', 'date'] as const) {
      expect(sortReleases(list, sort).map((r) => r.guid)).toEqual(['ok', 'rejected']);
    }
  });

  it('tolerates missing numbers rather than producing NaN order', () => {
    const list = [release({ guid: 'a', sizeBytes: null }), release({ guid: 'b', sizeBytes: 5 })];
    expect(sortReleases(list, 'size').map((r) => r.guid)).toEqual(['b', 'a']);
  });
});

describe('a release that says nothing of a column', () => {
  it('counts for zero there and keeps its place', () => {
    const zero = release({
      guid: 'zero',
      sizeBytes: 0,
      seeders: 0,
      publishedAt: '1970-01-01T00:00:00Z',
    });
    const none = release({ guid: 'none' });
    const unreadable = release({ guid: 'unreadable', publishedAt: 'soon' });

    for (const sort of ['size', 'seeders', 'date'] as const) {
      const sorted = sortReleases([zero, none, unreadable], sort);

      expect(sorted.map((r) => r.guid)).toEqual(['zero', 'none', 'unreadable']);
    }
  });
});

describe('targetLabel', () => {
  it('names what the release would satisfy', () => {
    expect(targetLabel(release({ target: 'movie' }))).toBeNull();
    expect(targetLabel(release({ target: 'season', season: 3 }))).toBe('S03');
    expect(targetLabel(release({ target: 'episode', season: 3, episodes: [7] }))).toBe('S03E07');
  });

  it('counts what the indexer left out as zero', () => {
    expect(targetLabel(release({ target: 'season' }))).toBe('S00');
    expect(targetLabel(release({ target: 'episode', season: 3, episodes: [] }))).toBe('S03E00');
    expect(targetLabel(release({ target: 'episode', season: 3 }))).toBe('S03E00');
  });
});

describe('releaseSortOf', () => {
  it('reads a column the table can sort by', () => {
    expect(releaseSortOf('seeders')).toBe('seeders');
  });

  it('refuses a column it cannot sort by', () => {
    expect(releaseSortOf('indexer')).toBeNull();
  });
});

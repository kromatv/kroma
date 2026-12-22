import { RequestId } from '@kromatv/client/requests';
import { describe, expect, it } from 'vitest';
import { missingEntry as entry } from '../requests.fixture';
import {
  entryOrigin,
  episodeRefs,
  episodesOf,
  epKey,
  groupByTitle,
  splitByFollowing,
  unitCount,
} from './missing-model';

const req = (id: string) => RequestId.parse(id);

describe('epKey', () => {
  it('keys a requested row on its request', () => {
    expect(epKey(entry({ requestId: req('req_7') }))).toBe('req_7:1:2');
  });

  it('falls back to the tmdb id for a scan gap nobody requested', () => {
    // Two different shows can both be at season 1 episode 2, so the id has to
    // be in the key or their rows would share a selection.
    expect(epKey(entry())).toBe('tmdb:1399:1:2');
    expect(epKey(entry({ tmdbId: 66732 }))).toBe('tmdb:66732:1:2');
  });

  it('reads a film, which has no season or episode, as zero', () => {
    expect(epKey(entry({ kind: 'movie', season: null, episode: null }))).toBe('tmdb:1399:0:0');
  });

  it('separates every row of one season', () => {
    const rows = [1, 2, 3].map((episode) => epKey(entry({ episode })));
    expect(new Set(rows).size).toBe(3);
  });
});

describe('entryOrigin', () => {
  it('reads a row a request answers for as that request, whatever its status', () => {
    expect(entryOrigin(entry({ requestId: req('req_7'), status: 'wanted' }))).toBe('request');
    expect(entryOrigin(entry({ requestId: req('req_7'), status: 'missing' }))).toBe('request');
  });

  it('reads an unrequested wanted row as one monitoring holds', () => {
    expect(entryOrigin(entry({ requestId: null, status: 'wanted' }))).toBe('monitored');
  });

  it('reads an unrequested missing row as a library-scan gap', () => {
    expect(entryOrigin(entry({ requestId: null, status: 'missing' }))).toBe('gap');
  });
});

describe('groupByTitle', () => {
  it('gathers the entries of one title under one group, in arrival order', () => {
    const groups = groupByTitle([
      entry({ requestId: req('req_1'), episode: 1 }),
      entry({ requestId: req('req_2'), tmdbId: 66732, title: 'Stranger Things', episode: 1 }),
      entry({ requestId: req('req_1'), episode: 2 }),
    ]);
    expect(groups.map((g) => g.title)).toEqual(['Le Trône de fer', 'Stranger Things']);
    expect(groups[0]?.items.map((e) => e.episode)).toEqual([1, 2]);
    expect(groups[1]?.items).toHaveLength(1);
  });

  it('keeps the order the server sent rather than sorting', () => {
    // The server already ranks these; re-sorting here would silently override it.
    const groups = groupByTitle([
      entry({ tmdbId: 3, title: 'Zoulou' }),
      entry({ tmdbId: 1, title: 'Alpha' }),
      entry({ tmdbId: 2, title: 'Milieu' }),
    ]);
    expect(groups.map((g) => g.title)).toEqual(['Zoulou', 'Alpha', 'Milieu']);
  });

  it('splits two unrequested titles that only differ by tmdb id', () => {
    const groups = groupByTitle([
      entry({ tmdbId: 1, title: 'Le Bureau' }),
      entry({ tmdbId: 2, title: 'The Office' }),
    ]);
    expect(groups).toHaveLength(2);
  });

  it('keeps a requested and an unrequested row of the same show apart', () => {
    // They are different rows to the page: one can be retried, the other cannot.
    const groups = groupByTitle([entry({ requestId: req('req_1') }), entry({ requestId: null })]);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.requestId).toBe('req_1');
    expect(groups[1]?.requestId).toBeNull();
  });

  it('marks the group with what put its first row on the list', () => {
    const groups = groupByTitle([
      entry({ requestId: req('req_1') }),
      entry({ tmdbId: 2, status: 'wanted' }),
      entry({ tmdbId: 3, status: 'missing' }),
    ]);

    expect(groups.map((g) => g.origin)).toEqual(['request', 'monitored', 'gap']);
  });

  it('carries the title fields off the first entry of each group', () => {
    const [group] = groupByTitle([
      entry({ requestId: req('req_1'), year: 2011, posterUrl: '/api/images/a' }),
      entry({ requestId: req('req_1'), year: 1999, posterUrl: '/api/images/b', episode: 3 }),
    ]);
    expect(group).toMatchObject({ year: 2011, posterUrl: '/api/images/a', kind: 'show' });
  });

  it('answers an empty list with no groups', () => {
    expect(groupByTitle([])).toEqual([]);
  });
});

describe('splitByFollowing', () => {
  it('keeps what the server wants apart from the gaps nobody follows', () => {
    const groups = groupByTitle([
      entry({ requestId: req('req_1') }),
      entry({ tmdbId: 2, status: 'wanted' }),
      entry({ tmdbId: 3, status: 'missing' }),
    ]);

    const { followed, unfollowed } = splitByFollowing(groups);

    expect(followed.map((g) => g.origin)).toEqual(['request', 'monitored']);
    expect(unfollowed.map((g) => g.origin)).toEqual(['gap']);
  });
});

describe('unitCount', () => {
  it('counts the rows of every group, not the groups', () => {
    const groups = groupByTitle([
      entry({ requestId: req('req_1'), episode: 1 }),
      entry({ requestId: req('req_1'), episode: 2 }),
      entry({ tmdbId: 2, status: 'wanted' }),
    ]);

    expect(unitCount(groups)).toBe(3);
  });
});

describe('episodeRefs', () => {
  it('drops a film, which has neither a season nor an episode', () => {
    const refs = episodeRefs([
      entry({ season: 2, episode: 7 }),
      entry({ kind: 'movie', season: null, episode: null }),
    ]);

    expect(refs).toEqual([{ season: 2, episode: 7 }]);
  });

  it('drops a row that names only a season or only an episode', () => {
    expect(episodeRefs([entry({ episode: null }), entry({ season: null })])).toEqual([]);
  });
});

describe('episodesOf', () => {
  it('keeps the rows of a show that name an episode', () => {
    const numbered = entry({ episode: 4 });
    const groups = groupByTitle([numbered, entry({ episode: null }), entry({ season: null })]);

    expect(groups.map(episodesOf)).toEqual([[numbered]]);
  });

  it('answers none for a film, whatever its row says', () => {
    const groups = groupByTitle([entry({ kind: 'movie' })]);

    expect(groups.map(episodesOf)).toEqual([[]]);
  });
});

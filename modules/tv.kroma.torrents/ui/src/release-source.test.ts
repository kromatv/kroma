import { describe, expect, it } from 'vitest';
import { aRelease, INSPECTED_EPISODE } from './manual-grab.fixture';
import { sourceFromLink, sourceFromRelease, sourceFromTorrent } from './release-source';

describe('a release an indexer found', () => {
  it('goes by its parsed title, which a provider can match', () => {
    const release = aRelease({ detailsUrl: 'https://indexer.test/1' });

    expect(sourceFromRelease(release)).toEqual({
      magnet: 'magnet:?xt=urn:btih:dune',
      protocol: 'torrent',
      releaseTitle: 'Dune.2021.1080p.BluRay.x265-GRP',
      detailsUrl: 'https://indexer.test/1',
      kind: 'movie',
      title: 'Dune',
      year: 2021,
      season: null,
      episodes: null,
    });
  });

  it.each([
    { season: 2, episode: 5, covers: { kind: 'episode', season: 2, episodes: [5] } },
    { season: 2, episode: null, covers: { kind: 'season', season: 2, episodes: null } },
    { season: 0, episode: 0, covers: { kind: 'episode', season: 0, episodes: [0] } },
    { season: null, episode: 5, covers: { kind: 'movie', season: null, episodes: [5] } },
  ])('covers $covers.kind for season $season and episode $episode', ({ covers, ...numbers }) => {
    expect(sourceFromRelease(aRelease(numbers))).toMatchObject(covers);
  });

  it('has nothing to read when the indexer gave no link', () => {
    expect(sourceFromRelease(aRelease({ downloadUrl: null })).magnet).toBe('');
  });
});

describe('a torrent file', () => {
  it('covers what it says about itself', () => {
    expect(sourceFromTorrent(INSPECTED_EPISODE)).toEqual({
      magnet: 'magnet:?xt=urn:btih:severance',
      protocol: 'torrent',
      releaseTitle: 'Severance.S02E03.1080p',
      detailsUrl: null,
      kind: 'episode',
      title: 'Severance',
      year: 2022,
      season: 2,
      episodes: [3, 4],
    });
  });

  it('is a film with no title when it says neither', () => {
    const source = sourceFromTorrent({ ...INSPECTED_EPISODE, kind: 'unknown', title: null });

    expect(source).toMatchObject({ kind: 'movie', title: '' });
  });
});

describe('a pasted link', () => {
  it('says nothing but where it leads', () => {
    expect(sourceFromLink('  https://nzb.test/1.nzb ', 'usenet')).toEqual({
      magnet: 'https://nzb.test/1.nzb',
      protocol: 'usenet',
      releaseTitle: '',
      detailsUrl: null,
      kind: 'movie',
      title: '',
      year: null,
      season: null,
      episodes: null,
    });
  });
});

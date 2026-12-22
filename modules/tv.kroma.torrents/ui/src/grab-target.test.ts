import { describe, expect, it } from 'vitest';
import { numberIn, numbersOf, targetNamedBy } from './grab-target';
import { aRelease, INSPECTED_EPISODE } from './manual-grab.fixture';
import { sourceFromLink, sourceFromRelease, sourceFromTorrent } from './release-source';

describe('the target a release names', () => {
  it('fills the fields with its numbers, the first episode of several', () => {
    expect(targetNamedBy(sourceFromTorrent(INSPECTED_EPISODE))).toEqual({
      kind: 'episode',
      tmdbId: null,
      title: 'Severance',
      year: '2022',
      season: '2',
      episode: '3',
    });
  });

  it('keeps the specials as season 0, and an episode 0 of theirs', () => {
    const target = targetNamedBy(sourceFromRelease(aRelease({ season: 0, episode: 0 })));

    expect(target).toMatchObject({ kind: 'episode', season: '0', episode: '0' });
    expect(numbersOf(target)).toEqual({ season: 0, episode: 0 });
  });

  it('leaves empty what the release does not say', () => {
    expect(targetNamedBy(sourceFromLink('magnet:?x', 'torrent'))).toEqual({
      kind: 'movie',
      tmdbId: null,
      title: '',
      year: '',
      season: '',
      episode: '',
    });
  });
});

describe('the numbers of a target', () => {
  it.each([
    ['movie', null, null],
    ['season', 2, null],
    ['episode', 2, 5],
  ] as const)('of a %s are season %j and episode %j', (kind, season, episode) => {
    expect(numbersOf({ kind, season: '2', episode: '5' })).toEqual({ season, episode });
  });

  it.each([
    ['', null],
    ['07', 7],
    ['0', 0],
  ])('reads %j as %j', (text, number) => {
    expect(numberIn(text)).toBe(number);
  });
});

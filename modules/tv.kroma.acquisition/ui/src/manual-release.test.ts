import { describe, expect, it } from 'vitest';
import { grabBody, parsedUnit } from './manual-release';
import { manualRelease } from './release.fixture';

describe('grabBody', () => {
  it('sends a film with no number, whatever its name also parsed to', () => {
    expect(grabBody(manualRelease({ season: 2 }))).toEqual({
      magnetOrUrl: 'https://indexer.test/heat.torrent',
      protocol: 'torrent',
      releaseTitle: 'Heat.1995.1080p.BluRay',
      kind: 'movie',
      title: 'Heat',
      year: 1995,
      season: null,
      episode: null,
      tmdbId: null,
      onlyFiles: null,
      detailsUrl: null,
    });
  });

  it('sends an episode with its season', () => {
    expect(grabBody(manualRelease({ season: 2, episode: 5 }))).toMatchObject({
      kind: 'episode',
      season: 2,
      episode: 5,
    });
  });

  it('sends a season pack without the episode its name mentions', () => {
    expect(grabBody(manualRelease({ season: 2, episode: 5, fullSeason: true }))).toMatchObject({
      kind: 'season',
      season: 2,
      episode: null,
    });
  });

  it('falls back to the page of a release with no link to download', () => {
    const detailsUrl = 'https://indexer.test/heat';

    expect(grabBody(manualRelease({ downloadUrl: null, detailsUrl }))).toMatchObject({
      magnetOrUrl: detailsUrl,
      detailsUrl,
    });
    expect(grabBody(manualRelease({ downloadUrl: null })).magnetOrUrl).toBe('');
  });

  it('leaves the title out when its name parsed to none', () => {
    expect(grabBody(manualRelease({ parsedTitle: '' })).title).toBeNull();
  });
});

describe('parsedUnit', () => {
  it('is nothing for a film', () => {
    expect(parsedUnit(manualRelease({ episode: 5 }))).toBeNull();
  });

  it('is the season of a pack or of a name with no episode', () => {
    expect(parsedUnit(manualRelease({ season: 0 }))).toBe('S00');
    expect(parsedUnit(manualRelease({ season: 3, episode: 5, fullSeason: true }))).toBe('S03');
  });

  it('is the episode otherwise', () => {
    expect(parsedUnit(manualRelease({ season: 3, episode: 7 }))).toBe('S03E07');
  });
});

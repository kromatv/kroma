import { describe, expect, it } from 'vitest';
import type { JudgedFile } from './judgement-schemas';
import { evaluation } from './rules.fixtures';
import { upgradeScope } from './upgrade-scope';

function file(season: number | null, episode: number | null, belowTarget = true): JudgedFile {
  return {
    fileId: `${season}-${episode}`,
    season,
    episode,
    evaluation: evaluation('webdl-720p', 1),
    belowTarget,
  };
}

describe('upgradeScope', () => {
  it('searches the film', () => {
    expect(upgradeScope('movie', [file(null, null)])).toEqual({ scope: 'movie' });
  });

  it('searches the one episode under the goal', () => {
    expect(upgradeScope('show', [file(1, 1), file(1, 2, false)])).toEqual({
      scope: 'episode',
      season: 1,
      episode: 1,
    });
  });

  it('searches the season holding every episode under the goal', () => {
    expect(upgradeScope('show', [file(1, 1), file(1, 4)])).toEqual({ scope: 'season', season: 1 });
  });

  it.each([
    ['spanning two episodes', { ...file(2, 4), episodeEnd: 5 }],
    ['of no known episode', file(2, null)],
  ])('searches the season of a file %s', (_, one) => {
    expect(upgradeScope('show', [one])).toEqual({ scope: 'season', season: 2 });
  });

  it.each([
    ['the files sit in several seasons', [file(1, 1), file(2, 3)]],
    ['no file is under the goal', [file(1, 1, false)]],
  ])('searches the whole show when %s', (_, files) => {
    expect(upgradeScope('show', files)).toEqual({ scope: 'all' });
  });
});

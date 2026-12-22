import { describe, expect, it } from 'vitest';
import { linkBody } from './link-body';
import { aCandidate } from './manual-grab.fixture';

const NUMBERS = { season: 2, episode: 5 };

describe('what pins a title on a download', () => {
  it('names the title', () => {
    expect(linkBody('movie', aCandidate(), NUMBERS)).toMatchObject({
      kind: 'movie',
      tmdbId: 438631,
      title: 'Dune',
      year: 2021,
    });
  });

  it.each([
    ['movie', null, null],
    ['season', 2, null],
    ['episode', 2, [5]],
  ])('numbers a %s with season %j and episodes %j', (kind, season, episodes) => {
    expect(linkBody(kind, aCandidate(), NUMBERS)).toMatchObject({ season, episodes });
  });
});

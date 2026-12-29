import { describe, expect, it } from 'vitest';
import { metadata, show } from '#tv/shared/media.fixtures';
import { creditsOnScreen } from '#tv/features/catalog/detail/credits-on-screen';

const actor = (name: string, character: string) => ({ name, character, profileUrl: null });

describe('the credits of a series page', () => {
  const crew = [{ name: 'Hugh Howey', job: 'Creator', profileUrl: null }];
  const whole = [actor('Rebecca Ferguson', 'Juliette')];
  const detail = {
    show: show({ id: 's1', metadata: metadata({ cast: whole, crew }) }),
    seasons: [],
  };

  it('are who plays in the season on screen, and who made the series', () => {
    const cast = [actor('Common', 'Sims')];

    expect(creditsOnScreen({ detail, season: { number: 2, episodes: [], cast } })).toEqual({
      cast,
      crew,
    });
  });

  it.each([
    ['no season is on screen', null],
    ['the season does not say', { number: 1, episodes: [] }],
    ['the season names nobody', { number: 1, episodes: [], cast: [] }],
  ])('are who plays in the whole series when %s', (_when, season) => {
    expect(creditsOnScreen({ detail, season })).toEqual({ cast: whole, crew });
  });

  it.each([
    ['until the series lands', null],
    ['for a series with no metadata', { show: show({ id: 's1', metadata: null }), seasons: [] }],
  ])('are nobody %s', (_when, bare) => {
    expect(creditsOnScreen({ detail: bare, season: null })).toEqual({});
  });
});

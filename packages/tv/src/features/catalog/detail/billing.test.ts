import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { metadata, show } from '#tv/shared/media.fixtures';
import { billing, creditsOnScreen } from '#tv/features/catalog/detail/billing';

const t = createTranslator('en');

const actor = (name: string, character: string | null = null) => ({
  name,
  character,
  profileUrl: null,
});
const director = (name: string) => ({ name, job: 'Director', profileUrl: `/${name}.jpg` });

const names = (faces: ReturnType<typeof billing>) => faces.map((face) => face.name);

describe('who a title page credits', () => {
  it('leads with who directed it, then who plays in it', () => {
    const faces = billing(t, {
      cast: [actor('Zendaya', 'Chani')],
      crew: [director('Denis Villeneuve')],
    });

    expect(faces).toEqual([
      { name: 'Denis Villeneuve', role: 'Director', profileUrl: '/Denis Villeneuve.jpg' },
      { name: 'Zendaya', role: 'Chani', profileUrl: null },
    ]);
  });

  it('names a director who also acts in it once, as its director', () => {
    const faces = billing(t, {
      cast: [actor('Jordan Peele', 'Himself'), actor('Lupita Nyong’o')],
      crew: [director('Jordan Peele')],
    });

    expect(names(faces)).toEqual(['Jordan Peele', 'Lupita Nyong’o']);
    expect(faces[0]?.role).toBe('Director');
  });

  it('stops at sixteen people', () => {
    const cast = Array.from({ length: 20 }, (_, at) => actor(`Actor ${at}`));

    const faces = billing(t, { cast, crew: [director('Someone')] });

    expect(faces).toHaveLength(16);
    expect(faces.at(-1)?.name).toBe('Actor 14');
  });

  it('is nobody for a title without credits', () => {
    expect(billing(t, {})).toEqual([]);
    expect(billing(t, { cast: null, crew: null })).toEqual([]);
  });
});

describe('the credits of a series page', () => {
  const crew = [director('Hugh Howey')];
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

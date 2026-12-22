import type { Translate } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import {
  heldFilm,
  heldSeason,
  wantedFilm,
  wantedSeason,
  wantedShow,
} from '#web/features/catalog/detail/title-stage.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { factLine, overline } from './hero-lines';

const t: Translate = (key: string, vars?: Record<string, unknown>) =>
  vars ? `${key}:${Object.values(vars).join(',')}` : key;

const heardIn = (language: string | null) =>
  mediaItem({
    audio: { index: 0, codec: 'aac', channels: 2, language, title: null, default: true },
  });

describe('the line above the title', () => {
  it('names the first three genres and leaves out the rest', () => {
    const view = wantedFilm({ genres: ['Sci-Fi', 'Adventure', 'Drama', 'War'] });

    expect(overline(t, view)).toBe('Sci-Fi · Adventure · Drama');
  });

  it('names the only genre of a title with one', () => {
    expect(overline(t, wantedFilm({ genres: ['Drama'] }))).toBe('Drama');
  });

  it('says what kind of title it is when no genre is known', () => {
    expect(overline(t, wantedFilm())).toBe('content.film');
    expect(overline(t, wantedShow())).toBe('content.series');
  });
});

describe('the facts of a film', () => {
  it('are its year, its length and the language of the file', () => {
    const view = heldFilm({ runtimeMin: 155, playable: heardIn('eng') });

    expect(factLine(t, view)).toBe('2021 · format.runtimeHours:2,35 · lang.en');
  });

  it('leave out the language of a film not on disk', () => {
    expect(factLine(t, wantedFilm({ runtimeMin: 155 }))).toBe('2021 · format.runtimeHours:2,35');
  });

  it('leave out what is not known', () => {
    expect(factLine(t, heldFilm({ year: null, playable: heardIn('fra') }))).toBe('lang.fr');
  });
});

describe('the facts of a show', () => {
  it('count its seasons and the episodes on disk', () => {
    const view = wantedShow({ seasons: [heldSeason(1), heldSeason(2)] });

    expect(factLine(t, view)).toBe('2022 · content.seasonCount:2 · content.episodeCount:2');
  });

  it('count the episodes TMDB lists for a season with none on disk', () => {
    const view = wantedShow({ seasons: [heldSeason(1), wantedSeason(2, { episodeCount: 9 })] });

    expect(factLine(t, view)).toContain('content.episodeCount:10');
  });

  it('end with the length of an episode, and start without a year nobody knows', () => {
    const view = wantedShow({ year: null, runtimeMin: 50, seasons: [heldSeason(1)] });

    expect(factLine(t, view)).toBe(
      'content.seasonCount:1 · content.episodeCount:1 · format.runtimeMinutes:50',
    );
  });
});

import { Metadata, SearchHit, TmdbCredit } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { creditLine, creditRole, creditsOutsideLibrary } from './filmography';

const t: Translate = (key: string, _vars?: unknown) => key;

const known = (tmdbId: number) =>
  Metadata.parse({
    provider: 'tmdb',
    tmdbId,
    title: null,
    overview: null,
    genres: [],
    tmdbUrl: `https://tmdb.test/${tmdbId}`,
  });

const catalog = (id: string, metadata: Metadata | null) => ({
  id,
  title: id,
  year: null,
  library: 'lib',
  video: null,
  addedAt: '2026-01-01T00:00:00Z',
  metadata,
});

const item = (id: string, metadata: Metadata | null) => ({
  ...catalog(id, metadata),
  kind: 'movie',
  container: 'mkv',
  durationMs: null,
  relPath: null,
  audio: null,
  audioTracks: [],
  subtitles: [],
  showId: null,
  showTitle: null,
  season: null,
  episode: null,
  episodeEnd: null,
  episodeTitle: null,
  files: [],
});

const film = (tmdbId: number | null) =>
  SearchHit.parse({ type: 'movie', item: item(`itm_${tmdbId}`, tmdbId ? known(tmdbId) : null) });

const episode = (tmdbId: number) =>
  SearchHit.parse({ type: 'episode', item: item(`itm_ep${tmdbId}`, known(tmdbId)) });

const series = (tmdbId: number | null) =>
  SearchHit.parse({
    type: 'show',
    show: {
      ...catalog(`shw_${tmdbId}`, tmdbId ? known(tmdbId) : null),
      seasonCount: 1,
      episodeCount: 1,
    },
  });

const credit = (mediaType: 'movie' | 'tv', tmdbId: number) =>
  TmdbCredit.parse({ tmdbId, mediaType, title: `${mediaType} ${tmdbId}` });

describe('the credits of a person that the library does not hold', () => {
  it('leaves out the films and shows the library holds, in the provider order', () => {
    const credits = [credit('movie', 1), credit('tv', 2), credit('movie', 3), credit('tv', 4)];

    const outside = creditsOutsideLibrary(credits, [film(3), series(2)]);

    expect(outside).toEqual([credit('movie', 1), credit('tv', 4)]);
  });

  it('keeps a show whose provider number a held film shares', () => {
    const outside = creditsOutsideLibrary([credit('tv', 7)], [film(7)]);

    expect(outside).toEqual([credit('tv', 7)]);
  });

  it('holds nothing for a title the provider never matched, or an episode', () => {
    const credits = [credit('movie', 5), credit('tv', 6)];

    const outside = creditsOutsideLibrary(credits, [film(null), series(null), episode(5)]);

    expect(outside).toEqual(credits);
  });
});

describe('the line under a credit', () => {
  it('says the year and the part played', () => {
    const part = TmdbCredit.parse({
      ...credit('movie', 1),
      year: 2021,
      character: 'Paul Atreides',
    });

    expect(creditLine(t, part)).toBe('2021 · Paul Atreides');
  });

  it('says what it knows, and nothing when it knows neither', () => {
    const dated = TmdbCredit.parse({ ...credit('movie', 1), year: 2016 });

    expect(creditLine(t, dated)).toBe('2016');
    expect(creditLine(t, credit('tv', 2))).toBeUndefined();
  });

  it('says the job held when no part was played', () => {
    const directed = TmdbCredit.parse({ ...credit('movie', 1), year: 2021, job: 'Director' });

    expect(creditLine(t, directed)).toBe('2021 · person.role.director');
  });
});

describe('what a credit is for', () => {
  it('names the part before any job', () => {
    const both = TmdbCredit.parse({ ...credit('movie', 1), character: 'Loki', job: 'Director' });

    expect(creditRole(t, both)).toBe('Loki');
  });

  it('names a screenplay as writing and a score as composing', () => {
    const written = TmdbCredit.parse({ ...credit('movie', 1), job: 'Screenplay' });
    const scored = TmdbCredit.parse({ ...credit('movie', 2), job: 'Original Music Composer' });

    expect(creditRole(t, written)).toBe('person.role.writer');
    expect(creditRole(t, scored)).toBe('person.role.composer');
  });

  it('says nothing for a job the catalogs do not name', () => {
    const operated = TmdbCredit.parse({ ...credit('movie', 1), job: 'Camera Operator' });

    expect(creditRole(t, operated)).toBeUndefined();
  });
});

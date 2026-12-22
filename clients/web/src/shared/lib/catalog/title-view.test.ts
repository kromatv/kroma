import { MediaItem } from '@kromatv/client/media';
import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { tmdbMetaLine } from './title-view';
import { build } from './title-view.fixture';

const en = createTranslator('en');

describe('buildTitleView: movie source', () => {
  const movieItem = {
    id: 'mv1',
    title: 'Dune',
    year: 2021,
    video: { codec: 'hevc' },
    metadata: {
      tmdbId: 438631,
      originalTitle: 'Dune: Part One',
      rating: 8.1,
      overview: 'ov',
      tagline: 'tl',
      genres: ['Sci-Fi', 'Adventure'],
      crew: [
        { job: 'Director', name: 'Denis' },
        { job: 'Writer', name: 'Jon' },
      ],
      cast: [{ name: 'Timothee' }],
      studios: ['Legendary Pictures'],
    },
  };

  it('maps an owned movie with metadata + similar tiles', () => {
    const similar = [
      { id: 's-a', title: 'A', metadata: { genres: ['Action'] } },
      { id: 's-b', title: 'B', metadata: {} }, // no genre => content.film fallback
    ];
    const v = build({
      source: 'movie',
      item: movieItem as never,
      similar: similar as never,
      discover: { requestStatus: 'pending', requestProgress: 0 } as never,
    });
    expect(v.kind).toBe('movie');
    expect(v.tmdbId).toBe(438631);
    expect(v.localId).toBe('mv1');
    expect(v.inLibrary).toBe(true);
    expect(v.year).toBe(2021);
    expect(v.originalTitle).toBe('Dune: Part One');
    expect(v.rating).toBe(8.1);
    expect(v.genres).toEqual(['Sci-Fi', 'genre.adventure']);
    expect(v.runtimeMin).toBeNull();
    expect(v.poster).toBe('poster:mv1');
    expect(v.backdrop).toBe('bd:mv1');
    expect(v.directors.map((d) => d.name)).toEqual(['Denis']); // Writer filtered out
    expect(v.studios).toEqual(['Legendary Pictures']);
    expect(v.themeUrl).toBeNull();
    expect(v.playable).toBe(movieItem);
    expect(v.playLabel).toBeNull();
    expect(v.seasons).toEqual([]);
    expect(v.requestStatus).toBe('pending');
    expect(v.requestProgress).toBe(0);
    expect(v.canRequest).toBe(false); // owned movie is never requestable
    expect(v.similar).toEqual([
      {
        key: 's-a',
        title: 'A',
        poster: 'poster:s-a',
        genre: 'genre.action',
        localId: 's-a',
        tmdbId: null,
        kind: 'movie',
      },
      {
        key: 's-b',
        title: 'B',
        poster: 'poster:s-b',
        genre: 'content.film',
        localId: 's-b',
        tmdbId: null,
        kind: 'movie',
      },
    ]);
  });

  it('coalesces a movie with no metadata and no discover overlay', () => {
    const bare = { id: 'nobd', title: 'Bare', video: null };
    const v = build({ source: 'movie', item: bare as never, similar: [], discover: null });
    expect(v.tmdbId).toBeNull();
    expect(v.rating).toBeNull();
    expect(v.overview).toBeNull();
    expect(v.genres).toEqual([]);
    expect(v.directors).toEqual([]);
    expect(v.cast).toEqual([]);
    expect(v.studios).toEqual([]);
    expect(v.year).toBeNull();
    expect(v.backdrop).toBeNull(); // client returns null for id "nobd"
    expect(v.requestStatus).toBeNull();
    expect(v.requestProgress).toBeNull();
  });
});

const film = (durationMs: number, metadata: object) =>
  MediaItem.parse({
    id: 'mv2',
    title: 'Le Samouraï',
    kind: 'movie',
    year: 1967,
    library: 'films',
    video: null,
    addedAt: '2026-01-01T00:00:00Z',
    metadata: {
      provider: 'tmdb',
      tmdbId: 5511,
      title: 'Le Samouraï',
      overview: '',
      genres: [],
      tmdbUrl: 'https://www.themoviedb.org/movie/5511',
      ...metadata,
    },
    showId: null,
    showTitle: null,
    season: null,
    episode: null,
    episodeEnd: null,
    episodeTitle: null,
    container: 'mkv',
    durationMs,
    relPath: null,
    audio: null,
    audioTracks: [],
    subtitles: [],
    files: [],
  });

describe('buildTitleView: values given as empty or zero', () => {
  it('keeps a zero rating and empty texts as given', () => {
    const blank = { originalTitle: '', tagline: '', rating: 0, originalLanguage: '' };

    const v = build({ source: 'movie', item: film(6_300_000, blank), similar: [], discover: null });

    expect(v).toMatchObject({ ...blank, overview: '' });
  });
});

describe('buildTitleView: where and how long a title was made', () => {
  it('takes the written runtime, the countries and the language of a movie', () => {
    const item = film(6_300_000, { countries: ['FR', 'IT'], originalLanguage: 'fr', runtime: 105 });

    const v = build({ source: 'movie', item, similar: [], discover: null });

    expect(v.runtimeMin).toBe(105);
    expect(v.countries).toEqual(['FR', 'IT']);
    expect(v.originalLanguage).toBe('fr');
  });

  it('times a movie nobody wrote a runtime for by its file', () => {
    const v = build({ source: 'movie', item: film(10_260_000, {}), similar: [], discover: null });

    expect(v.runtimeMin).toBe(171);
    expect(v.countries).toEqual([]);
    expect(v.originalLanguage).toBeNull();
  });

  it('gives no runtime to a file shorter than half a minute', () => {
    const v = build({ source: 'movie', item: film(12_000, {}), similar: [], discover: null });

    expect(v.runtimeMin).toBeNull();
  });

  it('times a movie by its file before the runtime written for it', () => {
    const item = film(8_400_000, { runtime: 128 });

    const v = build({ source: 'movie', item, similar: [], discover: null });

    expect(v.runtimeMin).toBe(140);
  });

  it('takes the written runtime when the file runs under a minute', () => {
    const v = build({
      source: 'movie',
      item: film(12_000, { runtime: 128 }),
      similar: [],
      discover: null,
    });

    expect(v.runtimeMin).toBe(128);
  });
});

describe('tmdbMetaLine', () => {
  it('joins year and formatted runtime with a middle dot', () => {
    expect(tmdbMetaLine(en, 2024, 128)).toBe('2024 · 2h08');
  });

  it('omits runtime when it is zero/null', () => {
    expect(tmdbMetaLine(en, 2024, 0)).toBe('2024');
    expect(tmdbMetaLine(en, 2024, null)).toBe('2024');
  });

  it('shows only the runtime when the year is missing', () => {
    expect(tmdbMetaLine(en, null, 47)).toBe('47min');
  });

  it('is empty when both are missing', () => {
    expect(tmdbMetaLine(en, null, null)).toBe('');
    expect(tmdbMetaLine(en, 0, 0)).toBe('');
  });
});

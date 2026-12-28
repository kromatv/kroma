import type { Metadata } from '@kromatv/client/media';
import { describe, expect, it, vi } from 'vitest';
import type { Sortable } from './browse';
import { over, whiteInkOn } from '../format/contrast.fixture';
import { hueFromString } from '../format/format';
import {
  genreAccent,
  genreColors,
  genreHue,
  genreScrim,
  genreShowcaseOf,
  genreShowcases,
  genreTint,
  genreWash,
} from './genre-art';

const WHITE = [255, 255, 255];
const HUES = Array.from({ length: 360 }, (_, hue) => hue);

function hueBetween(a: string, b: string): number {
  const apart = Math.abs(genreHue(a) - genreHue(b));
  return Math.min(apart, 360 - apart);
}

function channelsOfHsl(hue: number, saturation: number, lightness: number): number[] {
  const chroma = saturation * Math.min(lightness, 1 - lightness);
  return [0, 8, 4].map((n) => {
    const k = (n + hue / 30) % 12;
    return 255 * (lightness - chroma * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  });
}

function title(p: {
  title: string;
  rating?: number | null;
  genres?: string[];
  backdropUrl?: string;
}): Sortable {
  const { title: name, rating = null, genres = [], backdropUrl } = p;
  return {
    title: name,
    year: null,
    addedAt: '2020-01-01T00:00:00Z',
    metadata: { rating, genres, backdropUrl },
  };
}

describe('genreShowcaseOf', () => {
  it('reads the titles when a genre is first asked for, and once', () => {
    const film = title({ title: 'Dune', genres: ['Drame', 'Crime'], backdropUrl: '/a.webp' });
    const read = vi.fn(() => film.metadata);
    const item: Sortable = {
      ...film,
      get metadata() {
        return read();
      },
    };
    const showcaseOf = genreShowcaseOf([item]);
    expect(read).not.toHaveBeenCalled();

    const drama = showcaseOf('drama');
    const reads = read.mock.calls.length;

    expect(drama).toBe(item);
    expect(showcaseOf('crime')).toBe(item);
    expect(showcaseOf('western')).toBeUndefined();
    expect(read).toHaveBeenCalledTimes(reads);
  });
});

describe('genreShowcases', () => {
  it('picks the best-rated backdropped title per genre (trim-tolerant)', () => {
    const items = [
      title({ title: 'no-art', rating: 9.9, genres: ['Drame'] }),
      title({
        title: 'good',
        rating: 8,
        genres: ['Drame', 'Crime'],
        backdropUrl: '/api/images/a.webp',
      }),
      title({ title: 'better', rating: 9, genres: [' Drame '], backdropUrl: '/api/images/b.webp' }),
    ];
    const picks = genreShowcases(items);
    expect(picks.get('drama')?.title).toBe('better');
    expect(picks.get('crime')?.title).toBe('good');
  });

  it('has no pick for a genre whose titles all lack backdrops', () => {
    const picks = genreShowcases([title({ title: 'x', rating: 10, genres: ['Western'] })]);
    expect(picks.get('western')).toBeUndefined();
  });

  it('ignores blank genre names', () => {
    const picks = genreShowcases([
      title({ title: 'x', genres: ['  '], backdropUrl: '/api/images/a.webp' }),
    ]);
    expect(picks.size).toBe(0);
  });

  it('fronts each genre with a different title when possible', () => {
    const items = [
      title({
        title: 'hit',
        rating: 9,
        genres: ['Drame', 'Guerre'],
        backdropUrl: '/api/images/a.webp',
      }),
      title({ title: 'other', rating: 5, genres: ['Drame'], backdropUrl: '/api/images/b.webp' }),
    ];
    const picks = genreShowcases(items);
    expect(picks.get('war')?.title).toBe('hit');
    expect(picks.get('drama')?.title).toBe('other');
  });

  it('takes the best-rated unused candidate when a genre has several', () => {
    const items = [
      title({ title: 'mid', rating: 7, genres: ['Drame'], backdropUrl: '/api/images/a.webp' }),
      title({ title: 'best', rating: 9, genres: ['Drame'], backdropUrl: '/api/images/b.webp' }),
      title({ title: 'low', rating: 3, genres: ['Drame'], backdropUrl: '/api/images/c.webp' }),
    ];
    expect(genreShowcases(items).get('drama')?.title).toBe('best');
  });

  it('ignores a backdropped title whose metadata carries no genre list', () => {
    const ungenred: Sortable = {
      title: 'ungenred',
      year: null,
      addedAt: '2020-01-01T00:00:00Z',
      metadata: { rating: 10, backdropUrl: '/api/images/z.webp' } as unknown as Metadata,
    };
    const drama = title({ title: 'x', genres: ['Drame'], backdropUrl: '/api/images/a.webp' });
    expect([...genreShowcases([ungenred, drama]).keys()]).toEqual(['drama']);
  });

  it('counts two entries of one title as the same picture', () => {
    const entry = (rating: number) =>
      title({
        title: 'Rick and Morty',
        rating,
        genres: ['Animation', 'Comedy'],
        backdropUrl: '/api/images/rick.webp',
      });
    const other = title({
      title: 'Airplane!',
      rating: 7,
      genres: ['Comedy'],
      backdropUrl: '/api/images/airplane.webp',
    });

    const picks = genreShowcases([entry(9), entry(8.9), other]);

    expect(picks.get('animation')?.title).toBe('Rick and Morty');
    expect(picks.get('comedy')?.title).toBe('Airplane!');
  });

  it('reuses a title rather than leaving a genre bare', () => {
    const only = title({
      title: 'only',
      genres: ['Drame', 'Guerre'],
      backdropUrl: '/api/images/a.webp',
    });
    const picks = genreShowcases([only]);
    expect(picks.get('drama')?.title).toBe('only');
    expect(picks.get('war')?.title).toBe('only');
  });
});

const twin = () =>
  title({ title: 'Dune', rating: 8, genres: ['Drama'], backdropUrl: '/api/images/a.webp' });

describe('two titles nothing tells apart', () => {
  it('picks the one the list gives first', () => {
    const [first, second] = [twin(), twin()];

    expect(genreShowcases([first, second]).get('drama')).toBe(first);
  });
});

describe('genreHue / genreColors', () => {
  it('ends the gradient thirty degrees past the hue it starts on', () => {
    const [from, to] = genreColors('k-drama');
    const hue = genreHue('k-drama');

    expect(from).toBe(`hsl(${hue}, 45%, 32%)`);
    expect(to).toBe(`hsl(${(hue + 30) % 360}, 60%, 12%)`);
  });

  it('gives both localizations of a genre the same curated hue', () => {
    expect(genreHue('Drame')).toBe(genreHue('Drama'));
    expect(genreColors('Comédie')).toEqual(genreColors('comedy'));
  });

  it('keeps neighbouring common genres visually distinct', () => {
    const hues = ['Action', 'Comédie', 'Drame', 'Horreur', 'Science-Fiction'].map(genreHue);
    expect(new Set(hues).size).toBe(hues.length);
  });

  it('hashes unknown genres deterministically into legacy-safe hsl()', () => {
    expect(genreHue('K-Drama')).toBe(genreHue('K-Drama'));
    expect(genreHue('K-Drama')).toBeLessThan(360);
    expect(genreColors('K-Drama')[0]).toMatch(/^hsl\(\d+, \d+%, \d+%\)$/);
  });

  it('hashes with the shared string hue (trimmed + lowercased)', () => {
    expect(genreHue(' K-Drama ')).toBe(hueFromString('k-drama'));
  });

  it('builds the accent and tint from the genre hue', () => {
    expect(genreAccent('Drame')).toBe(`hsl(${genreHue('Drame')}, 82%, 62%)`);
    expect(genreTint('Drame')).toContain(`hsla(${genreHue('Drame')}, `);
    expect(genreTint('Drame')).toContain('linear-gradient(to top');
  });

  it('tells apart the film genre and the series genre whose names start alike', () => {
    const turns = [hueBetween('action', 'action-adventure'), hueBetween('war', 'war-politics')];

    expect(Math.min(...turns)).toBeGreaterThanOrEqual(90);
  });

  it('grounds the words in the dark colour of the genre, gone at the top of their box', () => {
    const scrim = genreScrim('Drame');

    const stops = [...scrim.matchAll(/hsla\((\d+), 58%, 20%, ([\d.]+)\)/g)];

    expect(scrim).toContain('to top');
    expect(new Set(stops.map(([, hue]) => Number(hue)))).toEqual(new Set([genreHue('drama')]));
    expect(stops.map(([, , alpha]) => Number(alpha))).toEqual([0.96, 0.88, 0.74, 0]);
  });

  it('washes the whole picture in the colour the words stand on', () => {
    expect(genreWash('Drame')).toBe(`hsla(${genreHue('drama')}, 58%, 20%, 0.3)`);
  });

  it.each([
    ['name, up to 72% of its box', 2, 1],
    ['count, up to 40% of its box', 1, 0.86],
  ])('reads over a white picture whatever the hue: the %s', (_words, stop, ink) => {
    const alphas = [...genreScrim('Drame').matchAll(/, 20%, ([\d.]+)\)/g)].map(([, a]) =>
      Number(a),
    );

    const contrasts = HUES.map((hue) => {
      const deep = channelsOfHsl(hue, 0.58, 0.2);
      return whiteInkOn(over(deep, alphas[stop] ?? 0, over(deep, 0.3, WHITE)), ink);
    });

    expect(Math.min(...contrasts)).toBeGreaterThanOrEqual(4.5);
  });
});

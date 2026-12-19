import { describe, expect, it } from 'vitest';
import {
  type ListedTitle,
  loadedCatalog,
  posterFile,
  spotlightSummary,
  titleEntities,
  titleTarget,
} from './title-catalog';

const kinds = { movie: 'Film', show: 'Série' };

const listed = (id: string, title: string, year: number | null): ListedTitle => ({
  id,
  title,
  year,
  metadata: null,
});

const withArt = (id: string, posterUrl: string | null): ListedTitle => ({
  ...listed(id, 'Heat', 1995),
  metadata: { title: 'Heat', posterUrl },
});

describe('titleEntities', () => {
  it('names each title as its page does, with its kind and year beneath', () => {
    const movie = {
      ...listed('m1', 'heat.1995', 1995),
      metadata: { title: 'Heat', originalTitle: 'Heat' },
    };
    const show = listed('s1', 'Dark', null);

    expect(titleEntities([movie], [show], kinds)).toEqual([
      { id: 'movie:m1', title: 'Heat', subtitle: 'Film · 1995', synonyms: ['heat.1995'] },
      { id: 'show:s1', title: 'Dark', subtitle: 'Série', synonyms: [] },
    ]);
  });

  it('answers to the original title too, once', () => {
    const metadata = { title: 'Amélie', originalTitle: "Le Fabuleux Destin d'Amélie Poulain" };
    const movie = { ...listed('m2', 'Amélie', 2001), metadata };

    expect(titleEntities([movie], [], kinds)[0]?.synonyms).toEqual([
      "Le Fabuleux Destin d'Amélie Poulain",
    ]);
  });

  it('leaves out a title with no name the system could say', () => {
    expect(titleEntities([listed('m3', '  ', 2020)], [], kinds)).toEqual([]);
  });

  it('carries the summary Spotlight shows beside the poster', () => {
    const movie = {
      ...withArt('m1', '/api/images/a.webp'),
      metadata: { title: 'Heat', posterUrl: '/api/images/a.webp', overview: 'A heist.' },
    };

    expect(titleEntities([movie], [], kinds)[0]?.metadata).toEqual({
      poster: posterFile('movie', movie),
      summary: 'A heist.',
    });
  });
});

const about = (overview: string | null): ListedTitle => ({
  ...listed('m1', 'Heat', 1995),
  metadata: { title: 'Heat', overview },
});

describe('spotlightSummary', () => {
  it('keeps a short summary whole', () => {
    expect(spotlightSummary(about('  A heist in Los Angeles. '))).toBe('A heist in Los Angeles.');
  });

  it('cuts a long summary after its last whole word', () => {
    const summary = spotlightSummary(about(`${'word '.repeat(80)}end`)) ?? '';

    expect(summary.length).toBeLessThanOrEqual(301);
    expect(summary).toMatch(/word…$/);
  });

  it('cuts a summary written without spaces where it fills the room', () => {
    expect(spotlightSummary(about('字'.repeat(400)))).toBe(`${'字'.repeat(300)}…`);
  });

  it('has no summary for a title without one', () => {
    expect(spotlightSummary(about(null))).toBeNull();
    expect(spotlightSummary(about('   '))).toBeNull();
    expect(spotlightSummary(listed('m1', 'Heat', 1995))).toBeNull();
  });
});

describe('posterFile', () => {
  it('names a poster after its title and its picture', () => {
    const first = posterFile('movie', withArt('m1', '/api/images/a.webp'));

    expect(first).toMatch(/^movie-m1-[a-z\d]+$/);
    expect(posterFile('movie', withArt('m1', '/api/images/b.webp'))).not.toBe(first);
    expect(posterFile('show', withArt('m1', '/api/images/a.webp'))).not.toBe(first);
  });

  it('keeps a file name out of an id the file system would read as a path', () => {
    expect(posterFile('show', withArt('a/b:c', '/api/images/a.webp'))).toMatch(/^show-a_b_c-/);
  });

  it('has no poster for a title without artwork of its own', () => {
    expect(posterFile('movie', withArt('m1', null))).toBeNull();
    expect(posterFile('movie', listed('m1', 'Heat', 1995))).toBeNull();
  });
});

describe('loadedCatalog', () => {
  it('waits until both lists have arrived', () => {
    const show = listed('s1', 'Dark', null);

    expect(loadedCatalog(undefined, [show], kinds)).toBeNull();
    expect(loadedCatalog([], undefined, kinds)).toBeNull();
    expect(loadedCatalog([], [show], kinds)?.map(({ id }) => id)).toEqual(['show:s1']);
  });
});

describe('titleTarget', () => {
  it('reads back the title an id was written for', () => {
    expect(titleTarget('movie:m1')).toEqual({ type: 'movie', id: 'm1' });
    expect(titleTarget('show:a:b')).toEqual({ type: 'show', id: 'a:b' });
  });

  it('refuses an id this app never wrote', () => {
    expect(titleTarget('episode:e1')).toBeNull();
    expect(titleTarget('movie:')).toBeNull();
    expect(titleTarget('m1')).toBeNull();
  });
});

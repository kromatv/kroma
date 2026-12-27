import { resumeAt } from '@kromatv/client/test';
import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { continueData } from './continue-data';
import { film } from '#app/shared/catalog/film.fixture';
import { client, episode, resume, WATCHING } from './continue.fixture';

const en = createTranslator('en');
const fr = createTranslator('fr');

describe('the continue widget data', () => {
  it('describes the newest title in the reader language, with its link and artwork', () => {
    const { data } = continueData(WATCHING, { client, t: en });

    expect(data.first).toEqual({
      title: 'The Bear',
      episode: 'S2 · E7',
      left: '23min left',
      meta: 'S2 · E7 · 23min left',
      progress: 18 / 41,
      href: 'kroma://player/ep_bear',
      backdrop: expect.stringMatching(/^[\da-z]+\.webp$/),
    });
  });

  it('writes the time left in French for a French reader', () => {
    const { data } = continueData(WATCHING, { client, t: fr });

    expect(data.first?.meta).toBe('S2 · É7 · Encore 23min');
    expect(data.heading).toBe('Reprendre la lecture');
  });

  it('says a next episode is up next rather than giving its length', () => {
    const { data } = continueData(WATCHING, { client, t: en });

    expect(data.items[2]?.left).toBe('Up next');
  });

  it.each([
    ['its file', { durationMs: 5_400_000 }, '1h00 left'],
    ['nobody, and says nothing', { durationMs: null }, ''],
  ])('takes a length the player never told from %s', (_where, over, left) => {
    const entry = resumeAt(film('mv_long', 'Long', over), 1_800_000, null);

    expect(continueData([entry], { client, t: en }).data.first?.left).toBe(left);
  });

  it('keeps four titles, the newest apart from the rest', () => {
    const { data } = continueData(WATCHING, { client, t: en });

    expect(data.items.map((entry) => entry.title)).toEqual([
      'The Bear',
      'Dune: Part Two',
      'Shogun',
      'Blade Runner 2049',
    ]);
    expect(data.rest).toEqual(data.items.slice(1));
    expect(data.inline).toBe('The Bear · 23min left');
  });

  it('leaves out a title the viewer barely started', () => {
    const glanced = resume(film('mv_glanced', 'Glanced'), 0.5, 120);

    const { data } = continueData([glanced, ...WATCHING], { client, t: en });

    expect(data.first?.title).toBe('The Bear');
  });

  it('asks for each artwork once, under a name drawn from its address and width', () => {
    const twice = [
      resume(episode('ep_a', 'Same', [1, 1]), 5, 40),
      resume(film('ep_a', 'Same again'), 5, 40),
    ];

    const { data, images } = continueData(twice, { client, t: en });

    expect(images).toHaveLength(1);
    expect(images[0]?.file).toBe(data.first?.backdrop);
    expect(images[0]?.url).toMatch(/^https:\/\/nas\.test\/api\/images\/ep_a\.webp\?w=\d+$/);
  });

  it.each([
    ['p.webp', /\.webp$/],
    ['p', /\.jpg$/],
  ])('takes the poster %s for a title that has no backdrop', (poster, file) => {
    const plain = film('mv_poster', 'Poster only');
    const metadata = plain.metadata && {
      ...plain.metadata,
      backdropUrl: null,
      posterUrl: `/api/images/${poster}`,
    };

    const { images } = continueData([resume({ ...plain, metadata }, 30, 90)], { client, t: en });

    expect(images[0]?.url).toContain(`https://nas.test/api/images/${poster}?w=`);
    expect(images[0]?.file).toMatch(file);
  });

  it('leaves the artwork empty for a title that has none', () => {
    const bare = resume(film('mv_bare', 'Bare', { metadata: null }), 30, 90);

    const { data, images } = continueData([bare], { client, t: en });

    expect(data.first?.backdrop).toBe('');
    expect(images).toEqual([]);
  });

  it('gives an empty widget its own words', () => {
    const { data, images } = continueData([], { client, t: en });

    expect(data).toMatchObject({ first: null, items: [], rest: [], inline: 'Nothing to resume' });
    expect(data.emptyHint).toBe('What you start watching shows up here.');
    expect(images).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { type ListedTitle, loadedCatalog, titleEntities, titleTarget } from './title-catalog';

const kinds = { movie: 'Film', show: 'Série' };

const listed = (id: string, title: string, year: number | null): ListedTitle => ({
  id,
  title,
  year,
  metadata: null,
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

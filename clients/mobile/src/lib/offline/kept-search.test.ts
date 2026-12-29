import { entryTitle } from '@kromatv/core';
import { describe, expect, it, vi } from 'vitest';
import { filmCard, seriesCard } from './catalogue.fixture';
import { searchKept } from './kept-search';

const catalogue = {
  movies: [
    filmCard('m1', 'Le Fabuleux Destin d’Amélie Poulain', 'Amélie'),
    filmCard('m2', 'Dune'),
    filmCard('m3', 'Dune : Deuxième partie'),
    filmCard('m4', 'Les Dunes de sable'),
  ],
  shows: [seriesCard('s1', 'The Office'), seriesCard('s2', 'Dunes Parallèles')],
};

const titlesFor = (query: string) => searchKept(catalogue, query).map(entryTitle);

describe('searchKept', () => {
  it('finds a title whatever its accents and case', () => {
    expect(titlesFor('AMELIE')).toEqual(['Le Fabuleux Destin d’Amélie Poulain']);
  });

  it('finds a title by its original title', () => {
    expect(titlesFor('amélie')).toHaveLength(1);
  });

  it('needs every word of the query in the title', () => {
    expect(titlesFor('dune partie')).toEqual(['Dune : Deuxième partie']);
  });

  it('puts a title that starts with the query first, then one with a word that does', () => {
    expect(titlesFor('dune')).toEqual([
      'Dune',
      'Dune : Deuxième partie',
      'Dunes Parallèles',
      'Les Dunes de sable',
    ]);
  });

  it('puts titles that match as well as each other in title order', () => {
    const movies = [filmCard('m5', 'Saga two'), filmCard('m6', 'Saga one')];

    const found = searchKept({ movies, shows: [] }, 'saga').map(entryTitle);

    expect(found).toEqual(['Saga one', 'Saga two']);
  });

  it('leaves titles of the same name in the order it holds them', () => {
    const movies = [filmCard('m7', 'Fargo'), filmCard('m8', 'Fargo')];

    const found = searchKept({ movies, shows: [seriesCard('s3', 'Fargo')] }, 'fargo');

    expect(found.map((entry) => (entry.type === 'show' ? entry.show.id : entry.item.id))).toEqual([
      'm7',
      'm8',
      's3',
    ]);
  });

  it('keeps a film a film and a show a show', () => {
    const kinds = searchKept(catalogue, 'office').map((entry) => entry.type);

    expect(kinds).toEqual(['show']);
  });

  it('reads the names of a title once, whatever is typed after', () => {
    const kept = { movies: [filmCard('m9', 'Amélie')], shows: [] };
    searchKept(kept, 'a');
    const normalize = vi.spyOn(String.prototype, 'normalize');

    searchKept(kept, 'am');

    expect(normalize.mock.contexts).toEqual(['am']);
    normalize.mockRestore();
  });

  it('answers nothing for a blank query', () => {
    expect(searchKept(catalogue, '   ')).toEqual([]);
  });

  it('answers at most sixty titles', () => {
    const movies = Array.from({ length: 70 }, (_unused, at) => filmCard(`x${at}`, `Saga ${at}`));

    expect(searchKept({ movies, shows: [] }, 'saga')).toHaveLength(60);
  });
});

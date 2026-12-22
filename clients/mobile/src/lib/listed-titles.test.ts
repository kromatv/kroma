import { describe, expect, it } from 'vitest';
import { filmCard, seriesCard } from '#mobile/lib/offline/catalogue.fixture';
import { listedTitles } from './listed-titles';

const catalogue = {
  movies: [filmCard('f1', 'Heat'), filmCard('f2', 'Dune')],
  shows: [seriesCard('s1', 'The Office')],
};

describe('the titles a list of ids names', () => {
  it('gives them in the order of the ids, films and shows together', () => {
    const titles = listedTitles(['f2', 's1', 'f1'], catalogue);

    expect(titles).toEqual([
      { type: 'movie', item: catalogue.movies[1] },
      { type: 'show', show: catalogue.shows[0] },
      { type: 'movie', item: catalogue.movies[0] },
    ]);
  });

  it('leaves out an id the catalogue does not hold', () => {
    const titles = listedTitles(['gone', 'f1'], catalogue);

    expect(titles).toEqual([{ type: 'movie', item: catalogue.movies[0] }]);
  });

  it('takes an id both catalogues hold for the film', () => {
    const titles = listedTitles(['f1'], { ...catalogue, shows: [seriesCard('f1', 'Heat')] });

    expect(titles).toEqual([{ type: 'movie', item: catalogue.movies[0] }]);
  });
});

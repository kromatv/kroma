import { describe, expect, it } from 'vitest';
import { featuredTitles } from '#web/features/catalog/browse/featured-titles';
import { metadataOf } from '#web/features/catalog/catalog-stage.fixture';

const film = (title: string, rating: number | null, backdrop: string | null = '/art.jpg') => ({
  title,
  backdrop,
  metadata: rating === null ? null : metadataOf({ rating }),
});

const names = (titles: readonly { title: string }[]) => titles.map(({ title }) => title);

describe('featuredTitles', () => {
  it('puts the best rated first and one nobody rated last', () => {
    const titles = [film('unrated', null), film('worst', 0), film('best', 9), film('good', 7)];

    expect(names(featuredTitles(titles))).toEqual(['best', 'good', 'worst', 'unrated']);
  });

  it('leaves out a title with no artwork, however good it is', () => {
    expect(
      names(featuredTitles([film('bare', 10, null), film('blank', 9, ''), film('art', 5)])),
    ).toEqual(['art']);
  });

  it('stops at the six best', () => {
    const titles = Array.from({ length: 8 }, (_, at) => film(`t${at}`, at));

    expect(names(featuredTitles(titles))).toEqual(['t7', 't6', 't5', 't4', 't3', 't2']);
  });
});

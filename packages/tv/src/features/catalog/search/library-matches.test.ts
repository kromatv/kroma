import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { libraryMatches } from '#tv/features/catalog/search/library-matches';
import { mediaCard, metadata, show } from '#tv/shared/media.fixtures';

const t = createTranslator('en');

const DUNE = mediaCard({ id: 'm1', title: 'Dune', metadata: metadata({ genres: ['Adventure'] }) });
const HEAT = mediaCard({ id: 'm2', title: 'Heat', metadata: null });
const ANDOR = show({ id: 's1', title: 'Andor', metadata: metadata({ genres: ['Drama'] }) });
const LOADED = { movies: [DUNE, HEAT], shows: [ANDOR] };

const titled = (query: string) =>
  libraryMatches(query, LOADED, t).map((hit) =>
    hit.type === 'show' ? hit.show.title : hit.item.title,
  );

describe('the titles already on the television that a search names', () => {
  it('are those whose title holds it, in any case', () => {
    expect(titled('UN')).toEqual(['Dune']);
  });

  it('are those of a genre that holds it, the films before the series', () => {
    expect(titled('a')).toEqual(['Dune', 'Heat', 'Andor']);
    expect(titled('drama')).toEqual(['Andor']);
  });

  it('are none when nothing holds it, a title with no metadata included', () => {
    expect(titled('western')).toEqual([]);
  });

  it('say which are films and which are series', () => {
    const hits = libraryMatches('d', LOADED, t);

    expect(hits).toEqual([
      { type: 'movie', item: DUNE },
      { type: 'show', show: ANDOR },
    ]);
  });
});

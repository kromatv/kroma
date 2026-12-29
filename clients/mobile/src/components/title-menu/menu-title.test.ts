import { ItemId, type MediaItem, ShowId } from '@kromatv/client/media';
import { expect, it } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import { subjectOf } from './menu-title';

const nameOf = (item: MediaItem) => subjectOf({ kind: 'resume', item }).name;

it.each([
  [
    { kind: 'movie', id: ItemId.parse('itm_1'), name: 'Dune' },
    { id: 'itm_1', kind: 'movie' },
  ],
  [
    { kind: 'show', id: ShowId.parse('shw_1'), name: 'Fallout' },
    { id: 'shw_1', kind: 'show' },
  ],
  [
    { kind: 'resume', item: movie([]) },
    { id: 'i1', kind: 'movie' },
  ],
  [
    { kind: 'resume', item: episodeOf('shw_9') },
    { id: 'e1', kind: 'episode' },
  ],
  [
    { kind: 'episode', item: episodeOf('shw_9') },
    { id: 'e1', kind: 'episode' },
  ],
] as const)('acts on a $kind tile under the kind of what it shows', (title, subject) => {
  expect(subjectOf(title)).toMatchObject(subject);
});

it('names a title as the reader knows it, or by its file when nobody described it', () => {
  const film = movie([]);
  const metadata = {
    provider: 'tmdb',
    tmdbId: 129,
    title: 'Le Voyage de Chihiro',
    overview: null,
    genres: [],
    tmdbUrl: '',
  };

  expect(nameOf({ ...film, metadata })).toBe('Le Voyage de Chihiro');
  expect(nameOf({ ...film, metadata: null })).toBe(film.title);
});

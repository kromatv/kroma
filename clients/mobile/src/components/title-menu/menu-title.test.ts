import { ItemId, type MediaItem, ShowId } from '@kromatv/client/media';
import { expect, it } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import { subjectOf } from './menu-title';

it.each([
  ['a film', { kind: 'movie', id: ItemId.parse('itm_1'), name: 'Dune' }, 'itm_1', 'movie'],
  ['a show', { kind: 'show', id: ShowId.parse('shw_1'), name: 'Severance' }, 'shw_1', 'show'],
  ['a film left part way', { kind: 'resume', item: movie([]) }, 'i1', 'movie'],
  ['an episode left part way', { kind: 'resume', item: episodeOf('shw_9') }, 'e1', 'episode'],
  ['an episode of a list', { kind: 'episode', item: episodeOf('shw_9') }, 'e1', 'episode'],
] as const)('acts on %s under its own kind', (_what, title, id, kind) => {
  expect(subjectOf(title)).toMatchObject({ id, kind });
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

  const nameOf = (item: MediaItem) => subjectOf({ kind: 'resume', item }).name;

  expect(nameOf({ ...film, metadata })).toBe('Le Voyage de Chihiro');
  expect(nameOf({ ...film, metadata: null })).toBe(film.title);
});

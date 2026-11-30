// @vitest-environment jsdom

import { ShowDetail } from '@kromatv/client/media';
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { mediaItem } from '#web/shared/lib/cast.fixture';
import { build } from '#web/shared/lib/title-view.fixture';
import { TitleAdmin } from './title-admin.component';

const seen = vi.hoisted(() => ({ follow: vi.fn(), actions: vi.fn() }));

vi.mock('#web/features/catalog/follow-state.component', () => ({
  FollowState: (props: unknown) => seen.follow(props) ?? null,
}));
vi.mock('#web/features/catalog/title-actions.component', () => ({
  TitleActions: (props: unknown) => seen.actions(props) ?? null,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const episode = (season: number) =>
  mediaItem({ id: `e${season}`, kind: 'episode', season, episode: 1 });

const show = build({
  source: 'show',
  detail: ShowDetail.parse({
    show: {
      id: 'sh1',
      title: 'Severance',
      year: 2022,
      library: 'lib',
      video: null,
      addedAt: '2026-01-01T00:00:00Z',
      metadata: {
        provider: 'tmdb',
        tmdbId: 95396,
        title: 'Severance',
        overview: null,
        genres: [],
        tmdbUrl: 'https://www.themoviedb.org/tv/95396',
      },
      seasonCount: 3,
      episodeCount: 2,
    },
    seasons: [
      { number: 1, episodes: [episode(1)] },
      { number: 2, episodes: [] },
      { number: 3, episodes: [episode(3)] },
    ],
  }),
  similarShows: [],
  upNext: null,
  discover: null,
});

it('opens the menu of a show on disk with a poster for each season that has episodes', () => {
  render(<TitleAdmin view={show} localId="sh1" />);

  expect(seen.follow).toHaveBeenCalledWith({ kind: 'show', tmdbId: 95396 });
  expect(seen.actions).toHaveBeenCalledWith({
    kind: 'show',
    id: 'sh1',
    title: 'Severance',
    shown: show,
    seasons: [1, 3],
  });
});

it('offers a film no menu until it is on disk, and still lets it be followed', () => {
  const film = build({ source: 'movie', item: mediaItem(), similar: [], discover: null });

  render(<TitleAdmin view={film} localId={null} />);

  expect(seen.follow).toHaveBeenCalledWith({ kind: 'movie', tmdbId: null });
  expect(seen.actions).not.toHaveBeenCalled();
});

it('names a film on disk as an item in its menu', () => {
  const film = build({ source: 'movie', item: mediaItem(), similar: [], discover: null });

  render(<TitleAdmin view={film} localId="it1" />);

  expect(seen.actions).toHaveBeenCalledWith(expect.objectContaining({ kind: 'item', id: 'it1' }));
});

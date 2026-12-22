// @vitest-environment jsdom

import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mediaCard, metadata, show } from '#tv/shared/media.fixtures';
import {
  focused,
  holdOk,
  openCatalog,
  pick,
  remote,
} from '#tv/features/catalog/catalog-stage.fixture';
import { TvGenreGrid } from '#tv/features/catalog/tv-genre-grid.component';

vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: () => false, toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/mylist.component', () => ({
  useMyList: () => ({ has: () => false, toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/reactions', () => ({
  useReactions: () => ({ of: () => null, set: () => undefined }),
}));
vi.mock('#tv/shared/providers/continue', () => ({
  useContinue: () => ({ refresh: () => undefined }),
}));

const rated = (rating: number, ...genres: string[]) => metadata({ rating, genres });

const ALIEN = mediaCard({ id: 'm1', title: 'Alien', metadata: rated(8.2, 'Horror') });
const UP = mediaCard({ id: 'm2', title: 'Up', metadata: rated(8.3, 'Comedy') });
const FROM = show({ id: 's1', title: 'From', metadata: rated(8.9, 'Horror') });

const open = (slug: string) =>
  openCatalog(
    { screens: { genre: TvGenreGrid }, connection: { movies: [ALIEN, UP], shows: [FROM] } },
    (nav) => nav.go('genre', { slug }),
  );

const tiles = () =>
  screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'));

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(cleanup);

describe('the titles of one genre', () => {
  it('ranks its films and series together, the best rated first', async () => {
    await open('horror');

    expect(screen.getByText('Horror')).toBeTruthy();
    expect(screen.getByText('2 titles')).toBeTruthy();
    expect(tiles()).toEqual(['From', 'Alien']);
  });

  it('says so when no title carries it', async () => {
    await open('western');

    expect(screen.getByText('No genres yet.')).toBeTruthy();
  });

  it('starts on its first title, and again on the first of the next genre', async () => {
    const { go, nav } = await open('horror');
    const first = focused();

    await go(() => nav().swap('genre', { slug: 'comedy' }));

    expect(first).toBe('From');
    expect(focused()).toBe('Up');
  });

  it('opens the title picked', async () => {
    const { nav } = await open('comedy');

    await pick('Up');

    expect(nav().route).toEqual({ name: 'movie', params: { item: UP } });
  });

  it('leaves for the screen it came from on Back', async () => {
    await open('horror');

    await remote('Escape');

    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });

  it('closes the menu of a held title on Back before leaving', async () => {
    await open('horror');
    await holdOk();
    const offered = screen.queryByRole('dialog', { name: 'From' });

    await remote('Escape');

    expect(offered).toBeTruthy();
    expect(screen.getByText('2 titles')).toBeTruthy();
  });
});
